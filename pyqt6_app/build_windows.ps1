$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not (Test-Path .venv\Scripts\python.exe)) {
  py -3 -m venv .venv
}
. .venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt pyinstaller
Remove-Item -Recurse -Force build, dist -ErrorAction SilentlyContinue
pyinstaller --noconfirm --clean pyinstaller.spec
$mainDist = Join-Path $PSScriptRoot 'dist\ZhuoziqiangWhatsApp'
Write-Host "Build completed: $PSScriptRoot\dist\ZhuoziqiangWhatsApp"
