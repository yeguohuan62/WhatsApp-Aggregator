$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$installerDir = Join-Path $PSScriptRoot 'installer'
New-Item -ItemType Directory -Force $installerDir | Out-Null
$iscc = Get-Command ISCC.exe -ErrorAction SilentlyContinue
if (-not $iscc) {
  $iscc = Get-Command (Join-Path $env:ProgramFiles(x86) 'Inno Setup 6\ISCC.exe') -ErrorAction SilentlyContinue
}
if (-not $iscc) { throw '未找到 Inno Setup 编译器 ISCC.exe' }
& $iscc.Source (Join-Path $PSScriptRoot 'installer.iss')
if ($LASTEXITCODE -ne 0) { throw "Inno Setup failed with exit code $LASTEXITCODE" }
Write-Host "Installer created in: $installerDir"
