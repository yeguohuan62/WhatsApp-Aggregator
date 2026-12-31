$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
python build_check.py
. .\build_windows.ps1
$iscc = Get-Command ISCC.exe -ErrorAction SilentlyContinue
if ($iscc) {
  $installerDir = Join-Path $PSScriptRoot 'installer'
  New-Item -ItemType Directory -Force $installerDir | Out-Null
$version = if ($env:GITHUB_RUN_NUMBER) { "1.1.$($env:GITHUB_RUN_NUMBER)" } else { "1.1.0" }
& $iscc.Source "/DAppVersion=$version" (Join-Path $PSScriptRoot 'installer.iss')
  if ($LASTEXITCODE -ne 0) { throw "Inno Setup failed with exit code $LASTEXITCODE" }
  Write-Host "Installer created in: $installerDir"
} else {
  # CI 没有 Inno Setup 时仍保留可运行的便携包，不冒充安装程序。
  $package = Join-Path $PSScriptRoot 'ZhuoziqiangWhatsApp-PyQt6-Portable.zip'
  Remove-Item $package -Force -ErrorAction SilentlyContinue
  Compress-Archive -Path (Join-Path $PSScriptRoot 'dist\ZhuoziqiangWhatsApp\*') -DestinationPath $package -CompressionLevel Optimal
  Write-Warning "未检测到 ISCC.exe，仅生成便携 ZIP：$package"
}
