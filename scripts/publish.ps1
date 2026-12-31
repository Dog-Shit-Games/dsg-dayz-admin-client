#requires -Version 7.2
[CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High', DefaultParameterSetName = 'Update')]
param(
    [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version,
    [Parameter(Mandatory, ParameterSetName = 'Update')][ValidatePattern('^[1-9]\d+$')][string]$WorkshopId,
    [Parameter(Mandatory, ParameterSetName = 'Create')][switch]$CreateItem,
    [Parameter(Mandatory, ParameterSetName = 'Create')][string]$PreviewFile,
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9_]+$')][string]$SteamUser,
    [Parameter(Mandatory)][ValidatePattern('^[^"\\\r\n]{1,500}$')][string]$Notes,
    [string]$SteamCmd = 'steamcmd.exe',
    [ValidatePattern('\A[0-9a-fA-F]{64}\z')][string]$ManifestSHA256
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'package.ps1')
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root "dist\$Version"
$content = Join-Path $out '@DSGAdmin'
$commit = git -C $root rev-parse --verify "refs/tags/v$Version^{commit}"
if ($LASTEXITCODE -ne 0) { throw 'Missing release tag.' }
$pin = @{}
if ($ManifestSHA256) { $pin.ManifestSHA256 = $ManifestSHA256 }
$approvedDigest = Assert-DSGPackage -PackagePath $out -Version $Version -Commit $commit -PassThru @pin
$idFile = Join-Path $root 'dist\workshop-id.txt'
$itemId = $WorkshopId
$preview = ''
if ($CreateItem) {
    $vdf = Join-Path $root 'dist\first-workshop.vdf'
    if ((Test-Path -LiteralPath $idFile) -or (Test-Path -LiteralPath $vdf)) {
        throw 'Workshop creation already attempted. Check the existing item before retrying.'
    }
    $image = Get-Item -LiteralPath $PreviewFile
    if ($image.Extension -notin '.png', '.jpg', '.jpeg' -or $image.Length -ge 1MB) {
        throw 'Use a public JPG or PNG preview smaller than 1 MiB.'
    }
    $preview = '"previewfile" "' + $image.FullName + '"'
    $itemId = '0'
} else {
    if ((Get-Content -Raw -LiteralPath $idFile).Trim() -ne $WorkshopId) { throw 'Unexpected Workshop item ID.' }
    $vdf = Join-Path $out 'update.vdf'
}
if (!$PSCmdlet.ShouldProcess("PUBLIC DayZ Workshop item $itemId", "Upload DSG Admin $Version from $commit")) { return }
# Recheck after an interactive confirmation before creating the upload descriptor.
$current = git -C $root rev-parse --verify "refs/tags/v$Version^{commit}"
if ($LASTEXITCODE -ne 0 -or $current -cne $commit) { throw 'The release tag changed during confirmation.' }
Assert-DSGPackage -PackagePath $out -Version $Version -Commit $commit -ManifestSHA256 $approvedDigest
@"
"workshopitem"
{
    "appid" "221100"
    "publishedfileid" "$itemId"
    "contentfolder" "$content"
    $preview
    "visibility" "0"
    "title" "DSG Admin - PRE-ALPHA"
    "description" "Under active development. Expect breaking changes without notice. Production use is unsupported. Server-only telemetry for closed testing. https://github.com/Dog-Shit-Games/dsg-dayz-admin-client and https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec"
    "changenote" "$Version - $Notes"
}
"@ | Set-Content -LiteralPath $vdf -Encoding utf8NoBOM
# SteamCMD manages the interactive login and Steam Guard. Never pass passwords.
& $SteamCmd '+login' $SteamUser '+workshop_build_item' $vdf '+quit'
if ($LASTEXITCODE -ne 0) { throw 'SteamCMD reported an error. Check the Workshop logs before retrying.' }
if ($CreateItem) {
    $result = Get-Content -Raw -LiteralPath $vdf
    if ($result -notmatch '"publishedfileid"\s+"([1-9]\d+)"') {
        throw 'No new Workshop ID returned. Inspect Steam before retrying to avoid duplicates.'
    }
    $itemId = $Matches[1]
    Set-Content -LiteralPath $idFile -Value $itemId
}
Write-Host "Verify item $itemId and check the version after a fresh install."
