$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
python build_check.py
. .\build_windows.ps1
$package = Join-Path $PSScriptRoot 'ZhuoziqiangWhatsApp-PyQt6.zip'
Remove-Item $package -Force -ErrorAction SilentlyContinue
Compress-Archive -Path (Join-Path $PSScriptRoot 'dist\ZhuoziqiangWhatsApp\*') -DestinationPath $package -CompressionLevel Optimal
Write-Host "Package created: $package"
