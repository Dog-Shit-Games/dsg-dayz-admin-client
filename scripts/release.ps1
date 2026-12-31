#requires -Version 7.2
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version,
    [string]$Tools = "${env:ProgramFiles(x86)}\Steam\steamapps\common\DayZ Tools\Bin",
    [string]$PrivateKey = $env:DSG_SIGNING_KEY,
    [string]$PublicKey = $env:DSG_PUBLIC_KEY,
    [switch]$Trial
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'package.ps1')
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
    $source = Join-Path $root 'src\dsgadmin'
    $script = Get-Content -Raw -LiteralPath "$source\scripts\5_mission\DSGHeartbeat.c"
    $agent = [regex]::Match($script, '(?ms)^class DSGHeartbeatAgent\s*\{[^}]*?^\s*string version = "([0-9]+\.[0-9]+\.[0-9]+)";')
    if (!$agent.Success -or $agent.Groups[1].Value -cne $Version) {
        throw 'Version must match the heartbeat agent version in DSGHeartbeat.c.'
    }
    $id = [Guid]::NewGuid().ToString('N')
    Assert-DSGDirectory -Path (Join-Path $root 'build') -AllowMissing
    if ($Trial) {
        $commit = 'local trial'
        $out = Join-Path $root "build\trial-$id"
    } else {
        Assert-DSGDirectory -Path (Join-Path $root 'dist') -AllowMissing
        $status = git status --porcelain --untracked-files=all
        if ($LASTEXITCODE -ne 0 -or $status) { throw 'Release requires a clean checkout.' }
        $commit = git rev-parse --verify HEAD
        if ($LASTEXITCODE -ne 0) { throw 'Missing source commit.' }
        $out = Join-Path $root "dist\$Version"
        if (Test-Path -LiteralPath $out) { throw 'Release already exists. Preserve it for rollback.' }
    }

    foreach ($key in @($PrivateKey, $PublicKey)) {
        if (!$key -or !(Test-Path -LiteralPath $key -PathType Leaf)) { throw 'Set both signing key paths.' }
        if (!$Trial -and (Resolve-Path -LiteralPath $key).Path.StartsWith("$root\", [StringComparison]::OrdinalIgnoreCase)) {
            throw 'Store release keys outside the checkout.'
        }
    }
    $PrivateKey = (Resolve-Path -LiteralPath $PrivateKey).Path
    $PublicKey = (Resolve-Path -LiteralPath $PublicKey).Path
    if ($PrivateKey -notmatch '\.biprivatekey$' -or $PublicKey -cnotmatch '[\\/]([a-z0-9_-]+)\.bikey$') {
        throw 'Use a .biprivatekey and a lowercase .bikey.'
    }
    $keyName = [IO.Path]::GetFileNameWithoutExtension($PublicKey)
    if ([IO.Path]::GetFileNameWithoutExtension($PrivateKey) -cne $keyName) { throw 'Key names differ.' }
    node --test tests/check.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Client checks failed.' }

    # Only copy known code. Never package a profile, environment file or local key.
    $staging = Join-Path $root "build\stage-$id\dsgadmin"
    Assert-DSGDirectory -Path $staging -AllowMissing
    Assert-DSGDirectory -Path $out -AllowMissing
    $content = Join-Path $out '@DSGAdmin'
    $addons = Join-Path $content 'addons'
    $keys = Join-Path $content 'keys'
    New-Item -ItemType Directory -Path "$staging\scripts\5_mission", $addons, $keys | Out-Null
    $files = @('config.cpp', 'scripts\5_mission\DSGBackoff.c', 'scripts\5_mission\DSGHeartbeat.c',
        'scripts\5_mission\DSGExtensions.c', 'scripts\5_mission\DSGInventory.c',
        'scripts\5_mission\DSGPerformance.c', 'scripts\5_mission\DSGProfile.c', 'scripts\5_mission\DSGReporter.c')
    $secret = '(?i)-----BEGIN [^-]*PRIVATE KEY|\.biprivatekey|\.privatebikey|api_key"?\s*[:=]\s*"[^"]+|github_pat_|gh[pousr]_[a-zA-Z0-9]{30,}|https?://(?!127\.0\.0\.1")[a-z0-9]'
    foreach ($file in $files) {
        $path = Join-Path $source $file
        if ((Get-Content -Raw -LiteralPath $path) -match $secret) { throw "Possible secret or endpoint in $file" }
        Copy-Item -LiteralPath $path -Destination "$staging\$file"
    }

    $pbo = Join-Path $addons 'dsgadmin.pbo'
    & "$Tools\PboUtils\FileBank.exe" -property prefix=dsgadmin -dst $addons $staging
    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $pbo)) { throw 'FileBank failed.' }
    $packed = & "$Tools\PboUtils\BankRev.exe" -lf $pbo
    $expected = $files | ForEach-Object { "dsgadmin\$_" }
    if ($LASTEXITCODE -ne 0 -or !$packed -or (Compare-Object $expected $packed)) { throw 'Unexpected PBO contents.' }
    if ([Text.Encoding]::ASCII.GetString([IO.File]::ReadAllBytes($pbo)) -match $secret) {
        throw 'Possible secret in package.'
    }

    Copy-Item -LiteralPath $PublicKey -Destination $keys
    & "$Tools\DsUtils\DSSignFile.exe" $PrivateKey $pbo
    if ($LASTEXITCODE -ne 0) { throw 'Signing failed.' }
    $signature = "$pbo.$keyName.bisign"
    $verification = & "$Tools\DsUtils\DSCheckSignatures.exe" $addons $keys
    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $signature) -or "$verification".Trim() -ne "Signature $signature is OK") {
        throw "Signature verification failed. $verification"
    }
    Write-Host $verification
    Set-Content -LiteralPath "$content\mod.cpp" -Encoding utf8NoBOM -Value ('name = "DSG Admin"; version = "' + $Version + '";')
    Copy-Item -LiteralPath LICENSE -Destination "$content\LICENSE.txt"
    Copy-Item -LiteralPath PRIVACY.md -Destination $content

    $hashes = Get-DSGPackageHashes -PackagePath $out -Version $Version -BeforeMetadata
    Set-Content -LiteralPath "$out\SHA256SUMS" -Value $hashes -Encoding utf8NoBOM
    Set-Content -LiteralPath "$out\commit.txt" -Value $commit -Encoding utf8NoBOM
    if ($Trial) {
        Assert-DSGPackage -PackagePath $out -Version $Version -Trial
    } else {
        Assert-DSGPackage -PackagePath $out -Version $Version -Commit $commit
    }
    Write-Host "Verified $Version at $out ($commit). No Steam upload performed."
} finally {
    Pop-Location
}
