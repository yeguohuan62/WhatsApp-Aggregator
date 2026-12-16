param([Parameter(Mandatory=$true)][string]$UserDataPath)
$ErrorActionPreference = "Stop"
$Root = Join-Path $UserDataPath "translation"
$Venv = Join-Path $Root "venv"
$Python = Join-Path $Venv "Scripts\python.exe"
New-Item -ItemType Directory -Force -Path $Root | Out-Null

$BasePython = $null
$Launcher = Get-Command py -ErrorAction SilentlyContinue
if ($Launcher) {
  $Candidate = & py -3.11 -c "import sys; print(sys.executable)" 2>$null
  if ($LASTEXITCODE -eq 0 -and $Candidate -and (Test-Path $Candidate)) { $BasePython = $Candidate.Trim() }
}
if (-not $BasePython) {
  $PythonCommand = Get-Command python -ErrorAction SilentlyContinue
  if ($PythonCommand) { $BasePython = $PythonCommand.Source }
}
if (-not $BasePython) { throw "未找到 Python 3.11（64位）。请安装 Python 3.11 后重新运行本脚本。" }

$VersionCheck = & $BasePython -c "import sys,struct; print(str(sys.version_info.major)+'.'+str(sys.version_info.minor)+'|'+str(struct.calcsize('P')*8))"
if ($LASTEXITCODE -ne 0 -or $VersionCheck.Trim() -ne "3.11|64") {
  throw "本地翻译需要 Python 3.11（64位）。当前检测到：$VersionCheck。请安装正确版本后重试。"
}

& $BasePython -m venv $Venv
if ($LASTEXITCODE -ne 0) { throw "创建本地翻译环境失败。" }

& $Python -m pip install --upgrade pip
if ($LASTEXITCODE -ne 0) { throw "升级 pip 失败。" }
& $Python -m pip install argostranslate
if ($LASTEXITCODE -ne 0) { throw "安装 Argos Translate 失败。" }

$Setup = @'
import argostranslate.package
import argostranslate.translate
argostranslate.package.update_package_index()
packages = argostranslate.package.get_available_packages()
for source, target in [("es", "en"), ("en", "zh")]:
    installed = False
    langs = {x.code: x for x in argostranslate.translate.get_installed_languages()}
    if source in langs and target in langs and langs[source].get_translation(langs[target]):
        installed = True
    if installed:
        continue
    matches = [p for p in packages if p.from_code == source and p.to_code == target]
    if not matches:
        raise RuntimeError(f"缺少翻译模型：{source} -> {target}")
    argostranslate.package.install_from_path(matches[0].download())
print("OK")
'@
& $Python -c $Setup
if ($LASTEXITCODE -ne 0) { throw "下载或安装西班牙语/英语/中文离线模型失败。" }
Write-Host "本地翻译引擎安装完成。后续翻译在本机运行。"
