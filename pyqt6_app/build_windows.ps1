$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not (Test-Path .venv\Scripts\python.exe)) {
  py -3 -m venv .venv
}
. .venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt pyinstaller
Remove-Item -Recurse -Force build, dist -ErrorAction SilentlyContinue
pyinstaller --noconfirm --clean --distpath dist\main pyinstaller.spec
pyinstaller --noconfirm --clean --distpath dist\account account_process.spec
$mainDist = Join-Path $PSScriptRoot 'dist\ZhuoziqiangWhatsApp'
New-Item -ItemType Directory -Force $mainDist | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'dist\main\ZhuoziqiangWhatsApp.exe') $mainDist -Force
Copy-Item (Join-Path $PSScriptRoot 'dist\account\ZhuoziqiangAccountProcess.exe') $mainDist -Force
Write-Host "Build completed: $mainDist"
