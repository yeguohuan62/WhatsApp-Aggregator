param([Parameter(Mandatory=$true)][string]$UserDataPath)
$ErrorActionPreference = "Stop"
$Root = Join-Path $UserDataPath "translation"
$PythonHome = Join-Path $Root "python311"
$BasePython = Join-Path $PythonHome "python.exe"
$Venv = Join-Path $Root "venv"
$Python = Join-Path $Venv "Scripts\python.exe"
$PythonInstaller = Join-Path $Root "python-3.11.9-amd64.exe"
New-Item -ItemType Directory -Force -Path $Root | Out-Null

# Install an app-local official CPython runtime so users do not need Python preinstalled.
if (-not (Test-Path $BasePython)) {
  $PythonUrl = "https://www.python.org/ftp/python/3.11.9/python-3.11.9-amd64.exe"
  Write-Output "正在下载官方 Python 3.11.9 x64 运行环境..."
  Invoke-WebRequest -Uri $PythonUrl -OutFile $PythonInstaller -UseBasicParsing
  if (-not (Test-Path $PythonInstaller) -or (Get-Item $PythonInstaller).Length -lt 10MB) {
    throw "Python 安装包下载不完整，请检查网络后重试。"
  }
  Write-Output "正在安装本地 Python 运行环境..."
  $Install = Start-Process -FilePath $PythonInstaller -ArgumentList @(
    "/quiet", "InstallAllUsers=0", "TargetDir=$PythonHome",
    "Include_pip=1", "Include_launcher=0", "Include_test=0",
    "PrependPath=0", "Shortcuts=0"
  ) -Wait -PassThru -WindowStyle Hidden
  if ($Install.ExitCode -ne 0 -and $Install.ExitCode -ne 3010) {
    throw "Python 安装失败，退出代码：$($Install.ExitCode)"
  }
}
if (-not (Test-Path $BasePython)) { throw "本地 Python 运行环境未正确安装。" }

$VersionCheck = & $BasePython -c "import sys,struct; print(str(sys.version_info.major)+'.'+str(sys.version_info.minor)+'|'+str(struct.calcsize('P')*8))"
if ($LASTEXITCODE -ne 0 -or $VersionCheck.Trim() -ne "3.11|64") {
  throw "本地 Python 运行环境版本不正确：$VersionCheck"
}

if (-not (Test-Path $Python)) {
  & $BasePython -m venv $Venv
  if ($LASTEXITCODE -ne 0) { throw "创建本地翻译虚拟环境失败。" }
}
Write-Output "正在安装本地翻译组件..."
& $Python -m pip install --disable-pip-version-check --upgrade pip
if ($LASTEXITCODE -ne 0) { throw "安装 pip 失败，请检查网络或代理设置。" }
& $Python -m pip install --disable-pip-version-check argostranslate
if ($LASTEXITCODE -ne 0) { throw "安装 Argos Translate 组件失败，请检查网络或代理设置。" }

Write-Output "正在下载西班牙语和中文离线模型..."
$Setup = @'
import argostranslate.package
import argostranslate.translate
argostranslate.package.update_package_index()
packages = argostranslate.package.get_available_packages()
for source, target in [("es", "en"), ("en", "zh")]:
    langs = {x.code: x for x in argostranslate.translate.get_installed_languages()}
    if source in langs and target in langs and langs[source].get_translation(langs[target]):
        continue
    matches = [p for p in packages if p.from_code == source and p.to_code == target]
    if not matches:
        raise RuntimeError(f"缺少翻译模型：{source} -> {target}")
    argostranslate.package.install_from_path(matches[0].download())
print("OK")
'@
& $Python -c $Setup
if ($LASTEXITCODE -ne 0) { throw "下载或安装离线翻译模型失败，请检查网络是否能访问模型下载源。" }
Write-Output "本地翻译引擎安装完成。后续翻译在本机运行。"
