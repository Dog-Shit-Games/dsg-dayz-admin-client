#requires -Version 7.2
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$PackagePath,
    [Parameter(Mandatory)][string]$Version,
    [Parameter(Mandatory, ParameterSetName='Release')][string]$Commit,
    [Parameter(Mandatory, ParameterSetName='Trial')][switch]$Trial,
    [string]$ManifestSHA256
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'package.ps1')
Assert-DSGPackage @PSBoundParameters
Write-Host "Verified $Version package layout, metadata and hashes."
