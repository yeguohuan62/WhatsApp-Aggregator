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
pyinstaller --noconfirm --clean account_process.spec
$mainDist = Join-Path $PSScriptRoot 'dist\ZhuoziqiangWhatsApp'
$childDist = Join-Path $PSScriptRoot 'dist\ZhuoziqiangAccountProcess'
$childExe = Join-Path $childDist 'ZhuoziqiangAccountProcess.exe'
if (-not (Test-Path $childExe)) { throw "Account subprocess was not built: $childExe" }
Copy-Item $childExe -Destination $mainDist -Force
Write-Host "Build completed: $PSScriptRoot\dist\ZhuoziqiangWhatsApp"
