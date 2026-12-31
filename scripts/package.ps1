#requires -Version 7.2
# Shared by the local build, offline verification and manual Workshop preflight.
# Walk one level at a time. Never recurse through an unchecked entry.
function Assert-DSGEntry {
    param([IO.FileSystemInfo]$Item)
    if (($Item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $Item.LinkType) {
        throw 'Package links and reparse points are forbidden.'
    }
    if (!$IsWindows -and !$Item.PSIsContainer) {
        if ($Item.UnixStat.HardlinkCount -ne 1 -or $Item.UnixStat.ItemType -ne 'File') {
            throw 'Expected a single regular package file.'
        }
    }
}

function Get-DSGEntries {
    param([string]$Directory, [string[]]$Directories, [string[]]$Files)
    $items = @(Get-ChildItem -LiteralPath $Directory -Force -ErrorAction Stop)
    if ($items.Count -ne ($Directories.Count + $Files.Count)) { throw 'Unexpected package entry count.' }
    foreach ($item in $items) {
        Assert-DSGEntry $item
        $expected = if ($item.PSIsContainer) { $Directories } else { $Files }
        if ([Array]::IndexOf([string[]]@($expected), $item.Name) -lt 0) {
            throw 'Unexpected package path or entry type.'
        }
        if (!$item.PSIsContainer -and $item.Length -eq 0) { throw 'Empty package file.' }
    }
    return $items
}

function Assert-DSGDirectory {
    param([string]$Path, [switch]$AllowMissing)
    $absolute = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)
    $parents = [Collections.Generic.Stack[string]]::new()
    for ($dir = [IO.DirectoryInfo]::new($absolute); $null -ne $dir; $dir = $dir.Parent) {
        $parents.Push($dir.FullName)
    }
    foreach ($parent in $parents) {
        if ($AllowMissing -and !(Test-Path -LiteralPath $parent)) { return }
        $item = Get-Item -LiteralPath $parent -Force -ErrorAction Stop
        Assert-DSGEntry $item
        if (!$item.PSIsContainer) { throw 'Expected a package directory.' }
    }
}

function Get-DSGPackageHashes {
    param([string]$PackagePath, [string]$Version, [switch]$BeforeMetadata)
    Assert-DSGDirectory -Path $PackagePath
    $absolute = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($PackagePath)
    $sidecars = @()
    if (!$BeforeMetadata) {
        $sidecars = @('SHA256SUMS', 'commit.txt')
        # The existing manual publisher keeps this outside the uploaded folder.
        if (Test-Path -LiteralPath (Join-Path $absolute 'update.vdf')) { $sidecars += 'update.vdf' }
    }
    $null = Get-DSGEntries $absolute @('@DSGAdmin') $sidecars
    $content = Join-Path $absolute '@DSGAdmin'
    $files = @(Get-DSGEntries $content @('addons', 'keys') @('mod.cpp', 'LICENSE.txt', 'PRIVACY.md') |
        Where-Object { !$_.PSIsContainer })

    $keys = Join-Path $content 'keys'
    $key = @(Get-ChildItem -LiteralPath $keys -Force -ErrorAction Stop)
    if ($key.Count -ne 1 -or $key[0].Name -cnotmatch '\A([a-z0-9_-]+)\.bikey\z') {
        throw 'Expected one lowercase public key.'
    }
    $signature = 'dsgadmin.pbo.' + $Matches[1] + '.bisign'
    $files += Get-DSGEntries $keys @() @($key[0].Name)
    $files += Get-DSGEntries (Join-Path $content 'addons') @() @('dsgadmin.pbo', $signature)

    $mod = [IO.File]::ReadAllLines((Join-Path $content 'mod.cpp'))
    $expected = 'name = "DSG Admin"; version = "' + $Version + '";'
    if ($mod.Length -ne 1 -or !$expected.Equals($mod[0], [StringComparison]::Ordinal)) {
        throw 'Package version or mod metadata mismatch.'
    }
    foreach ($file in ($files | Sort-Object FullName)) {
        $relative = [IO.Path]::GetRelativePath($content, $file.FullName).Replace('/', '\')
        $hash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256 -ErrorAction Stop).Hash
        "$hash  $relative"
    }
}

function Assert-DSGPackage {
    param(
        [Parameter(Mandatory)][string]$PackagePath,
        [Parameter(Mandatory)][ValidatePattern('\A[0-9]+\.[0-9]+\.[0-9]+\z')][string]$Version,
        [Parameter(Mandatory, ParameterSetName='Release')][string]$Commit,
        [Parameter(Mandatory, ParameterSetName='Trial')][switch]$Trial,
        [ValidatePattern('\A[0-9a-fA-F]{64}\z')][string]$ManifestSHA256,
        [switch]$PassThru
    )
    if ($Trial) { $Commit = 'local trial' }
    elseif ($Commit -cnotmatch '\A[0-9a-f]{40}\z') { throw 'Expected a full lowercase Git commit ID.' }

    $actual = @(Get-DSGPackageHashes -PackagePath $PackagePath -Version $Version)
    $rootPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($PackagePath)
    $recorded = [IO.File]::ReadAllLines((Join-Path $rootPath 'commit.txt'))
    if ($recorded.Length -ne 1 -or !$Commit.Equals($recorded[0], [StringComparison]::Ordinal)) {
        throw 'Packaged commit does not match the expected build.'
    }
    $manifest = Join-Path $rootPath 'SHA256SUMS'
    $digest = (Get-FileHash -LiteralPath $manifest -Algorithm SHA256 -ErrorAction Stop).Hash
    if ($ManifestSHA256 -and $digest -ne $ManifestSHA256) {
        throw 'Manifest digest mismatch.'
    }
    $expected = [IO.File]::ReadAllLines($manifest)
    $entries = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach ($line in $expected) {
        if (!$entries.Add($line)) { throw 'Duplicate manifest entry.' }
    }
    if ($expected.Length -ne $actual.Count -or !$entries.SetEquals([string[]]$actual)) {
        throw 'Manifest does not match the six distributed files.'
    }
    if ($PassThru) { return $digest }
}
