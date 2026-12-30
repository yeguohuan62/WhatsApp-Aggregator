from PyInstaller.utils.hooks import collect_all

datas = []
binaries = []
hiddenimports = []
for package in ('PyQt6', 'PyQt6.QtWebEngineCore', 'PyQt6.QtWebEngineWidgets'):
    try:
        d, b, h = collect_all(package)
        datas += d
        binaries += b
        hiddenimports += h
    except Exception:
        pass

a = Analysis(['account_process.py'], pathex=['.'], binaries=binaries, datas=datas,
             hiddenimports=hiddenimports, hookspath=[], runtime_hooks=[], excludes=[])
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, a.binaries, a.datas, [], name='ZhuoziqiangAccountProcess',
          debug=False, strip=False, upx=True, console=False)
