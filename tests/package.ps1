#requires -Version 7.2
# Synthetic bytes only. Do not invoke a builder, signer, publisher or Git.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$repo = Split-Path -Parent $PSScriptRoot
. (Join-Path $repo 'scripts/package.ps1')
$verify = Join-Path $repo 'scripts/verify-package.ps1'
$version = '1.2.3'
$commit = 'a' * 40
$temp = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).ProviderPath
$scratch = Join-Path $temp ('dsg-package-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $scratch
$package = Join-Path $scratch 'fixture'
$content = Join-Path $package '@DSGAdmin'
$manifest = Join-Path $package 'SHA256SUMS'
$stamp = Join-Path $package 'commit.txt'
$pub = Join-Path $content 'keys/test.bikey'
$sig = Join-Path $content 'addons/dsgadmin.pbo.test.bisign'
$pbo = Join-Path $content 'addons/dsgadmin.pbo'
$metadata = Join-Path $content 'mod.cpp'
$privacy = Join-Path $content 'PRIVACY.md'
$license = Join-Path $content 'LICENSE.txt'
$modLine = 'name = "DSG Admin"; version = "1.2.3";'

function Assert-Rejected {
    param([string]$Case, [scriptblock]$Action)
    try { & $Action }
    catch { Write-Host "Rejected $Case"; return }
    throw "Incorrectly accepted $Case"
}

function Confirm-Fixture {
    Assert-DSGPackage -PackagePath $package -Version $version -Commit $commit
}

try {
    $null = New-Item -ItemType Directory -Path (Join-Path $content 'addons'), (Join-Path $content 'keys')
    foreach ($file in @($pub, $sig, $pbo, $privacy, $license)) {
        Set-Content -LiteralPath $file -Value 'fixture'
    }
    Set-Content -LiteralPath $metadata -Value $modLine
    $hashes = @(Get-DSGPackageHashes -PackagePath $package -Version $version -BeforeMetadata)
    if ($hashes.Count -ne 6) { throw 'Expected six checksums.' }
    Set-Content -LiteralPath $manifest -Value $hashes
    Set-Content -LiteralPath $stamp -Value $commit
    $pin = (Get-FileHash -LiteralPath $manifest -Algorithm SHA256).Hash
    $approvedDigest = Assert-DSGPackage -PackagePath $package -Version $version -Commit $commit -PassThru
    if ($approvedDigest -cne $pin) { throw 'Incorrect approval digest.' }
    & $verify -PackagePath $package -Version $version -Commit $commit -ManifestSHA256 $pin
    Set-Content -LiteralPath (Join-Path $package 'update.vdf') -Value 'previous descriptor'
    Confirm-Fixture
    Assert-Rejected 'wrong version' { & $verify -PackagePath $package -Version '1.2.4' -Commit $commit }
    Assert-Rejected 'wrong commit' { & $verify -PackagePath $package -Version $version -Commit ('b' * 40) }
    Assert-Rejected 'short commit' { & $verify -PackagePath $package -Version $version -Commit 'abcd' }
    Assert-Rejected 'release as trial' { & $verify -PackagePath $package -Version $version -Trial }
    Set-Content -LiteralPath $stamp -Value 'local trial'
    & $verify -PackagePath $package -Version $version -Trial
    Assert-Rejected 'trial as release' { Confirm-Fixture }
    Assert-Rejected 'trial as commit' { & $verify -PackagePath $package -Version $version -Commit 'local trial' }
    Set-Content -LiteralPath $stamp -Value @($commit,'extra')
    Assert-Rejected 'extra commit line' { Confirm-Fixture }
    Set-Content -LiteralPath $stamp -Value $commit

    foreach ($file in @($pub, $sig, $pbo, $metadata, $privacy, $license, $stamp, $manifest)) {
        $bytes = [IO.File]::ReadAllBytes($file)
        Add-Content -LiteralPath $file -Value 'changed'
        Assert-Rejected 'modified file' { Confirm-Fixture }
        Remove-Item -LiteralPath $file
        Assert-Rejected 'missing file' { Confirm-Fixture }
        [IO.File]::WriteAllBytes($file, $bytes)
    }
    Set-Content -LiteralPath $manifest -Value ($hashes[0..4] + $hashes[0])
    Assert-Rejected 'duplicate manifest row' { Confirm-Fixture }
    Set-Content -LiteralPath $manifest -Value ($hashes -replace 'PRIVACY.md', 'privacy.md')
    Assert-Rejected 'manifest case mismatch' { Confirm-Fixture }
    Set-Content -LiteralPath $manifest -Value ($hashes -replace 'PRIVACY.md', '../PRIVACY.md')
    Assert-Rejected 'manifest traversal' { Confirm-Fixture }
    Set-Content -LiteralPath $manifest -Value $hashes[5..0]
    Confirm-Fixture
    Assert-Rejected 'changed pinned manifest' { & $verify -PackagePath $package -Version $version -Commit $commit -ManifestSHA256 $pin }
    Set-Content -LiteralPath $pbo -Value 'replacement'
    $replacement = (Get-FileHash -LiteralPath $pbo -Algorithm SHA256).Hash
    Set-Content -LiteralPath $manifest -Value ($hashes -replace '^[0-9A-F]{64}(?=  addons\\dsgadmin\.pbo$)', $replacement)
    Confirm-Fixture
    Assert-Rejected 'replaced package with matching new manifest' {
        Assert-DSGPackage -PackagePath $package -Version $version -Commit $commit -ManifestSHA256 $approvedDigest
    }
    Set-Content -LiteralPath $pbo -Value 'fixture'
    Set-Content -LiteralPath $manifest -Value $hashes

    foreach ($extra in @('config.json', 'addons/.hidden', 'keys/private.biprivatekey')) {
        $path = Join-Path $content $extra
        Set-Content -LiteralPath $path -Value 'unlisted'
        Assert-Rejected 'additional file' { Confirm-Fixture }
        Remove-Item -LiteralPath $path -Force
    }
    $extraDir = Join-Path $content 'unused'
    $null = New-Item -ItemType Directory -Path $extraDir
    Assert-Rejected 'extra empty directory' { Confirm-Fixture }
    Remove-Item -LiteralPath $extraDir
    foreach ($case in @(
        @($sig, 'dsgadmin.pbo.other.bisign'),
        @($pub, 'other.bikey'),
        @($pub, 'UPPER.bikey'),
        @($privacy, 'profile.json')
    )) {
        $original = $case[0]
        $other = Join-Path (Split-Path -Parent $original) $case[1]
        $leaf = Split-Path -Leaf $original
        Remove-Item -LiteralPath $original
        Set-Content -LiteralPath $other -Value 'fixture'
        Set-Content -LiteralPath $manifest -Value ($hashes.Replace($leaf, $case[1]))
        Assert-Rejected 'renamed file with matching checksum' { Confirm-Fixture }
        Remove-Item -LiteralPath $other
        Set-Content -LiteralPath $original -Value 'fixture'
        Set-Content -LiteralPath $manifest -Value $hashes
    }
    Confirm-Fixture

    $target = Join-Path $scratch 'target'
    Set-Content -LiteralPath $target -Value 'fixture'
    Remove-Item -LiteralPath $license
    $null = New-Item -ItemType HardLink -Path $license -Target $target
    Assert-Rejected 'hard-linked payload' { Confirm-Fixture }
    Remove-Item -LiteralPath $license
    Set-Content -LiteralPath $license -Value 'fixture'
    $linkType = if ($IsWindows) { 'Junction' } else { 'SymbolicLink' }
    $linked = Join-Path $scratch 'linked'
    $null = New-Item -ItemType $linkType -Path $linked -Target $package
    Assert-Rejected 'linked package root' { & $verify -PackagePath $linked -Version $version -Commit $commit }
    Assert-Rejected 'linked parent of planned build directory' {
        Assert-DSGDirectory -Path (Join-Path $linked 'missing') -AllowMissing
    }
    Remove-Item -LiteralPath $linked
    $alternate = Join-Path $scratch 'alternate'
    $null = New-Item -ItemType Directory -Path $alternate
    Set-Content -LiteralPath (Join-Path $alternate 'test.bikey') -Value 'fixture'
    $keys = Join-Path $content 'keys'
    Remove-Item -LiteralPath $pub
    Remove-Item -LiteralPath $keys
    $null = New-Item -ItemType $linkType -Path $keys -Target $alternate
    Assert-Rejected 'linked keys directory' { Confirm-Fixture }
    Remove-Item -LiteralPath $keys
    $null = New-Item -ItemType Directory -Path $keys
    Set-Content -LiteralPath $pub -Value 'fixture'

    Confirm-Fixture
    Write-Host 'Synthetic package checks passed.'
} finally {
    $actual = (Resolve-Path -LiteralPath $scratch).ProviderPath
    if ($actual -cne $scratch -or (Split-Path -Parent $actual) -cne $temp.TrimEnd('\','/')) {
        throw 'Refusing cleanup outside the synthetic test directory.'
    }
    Remove-Item -LiteralPath $actual -Recurse -Force
}
