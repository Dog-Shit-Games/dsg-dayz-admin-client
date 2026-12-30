#requires -Version 7.2
[CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High', DefaultParameterSetName = 'Update')]
param(
    [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version,
    [Parameter(Mandatory, ParameterSetName = 'Update')][ValidatePattern('^[1-9]\d+$')][string]$WorkshopId,
    [Parameter(Mandatory, ParameterSetName = 'Create')][switch]$CreateItem,
    [Parameter(Mandatory, ParameterSetName = 'Create')][string]$PreviewFile,
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9_]+$')][string]$SteamUser,
    [Parameter(Mandatory)][ValidatePattern('^[^"\\\r\n]{1,500}$')][string]$Notes,
    [string]$SteamCmd = 'steamcmd.exe'
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
# Remove only after PA-05 has passed TLS and redirect checks on a production runtime.
if (!$WhatIfPreference) {
    throw 'PA-05 blocks all Workshop uploads. Only -WhatIf is available.'
}
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root "dist\$Version"
$content = Join-Path $out '@DSGAdmin'
$commit = (Get-Content -LiteralPath "$out\commit.txt" -Raw).Trim()
$tag = git -C $root rev-parse --verify "refs/tags/v$Version^{commit}"
if ($LASTEXITCODE -ne 0 -or $tag -ne $commit) { throw 'The release tag must point to the packaged commit.' }

$expected = Get-Content -LiteralPath "$out\SHA256SUMS"
$computed = Get-ChildItem -LiteralPath $content -Recurse -Force -File | Sort-Object FullName | ForEach-Object {
    $relative = [IO.Path]::GetRelativePath($content, $_.FullName)
    $hash = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash
    "$hash  $relative"
}
if ($computed.Count -ne 6 -or (Compare-Object $expected $computed)) {
    throw 'Unexpected or modified package contents.'
}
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
@"
"workshopitem"
{
    "appid" "221100"
    "publishedfileid" "$itemId"
    "contentfolder" "$content"
    $preview
    "visibility" "0"
    "title" "DSG Admin - PRE-ALPHA - DO NOT USE"
    "description" "Unsupported development build. DO NOT USE IN PRODUCTION. Server-only telemetry for closed testing. https://github.com/Dog-Shit-Games/dsg-dayz-admin-client and https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec"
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
