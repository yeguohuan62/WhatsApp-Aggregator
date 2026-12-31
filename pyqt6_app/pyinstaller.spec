from PyInstaller.utils.hooks import collect_all

hiddenimports = []
datas = []
binaries = []
for package in ('PyQt6', 'PyQt6.QtWebEngineCore', 'PyQt6.QtWebEngineWidgets'):
    try:
        d, b, h = collect_all(package)
        datas += d
        binaries += b
        hiddenimports += h
    except Exception:
        pass

a = Analysis(
    ['main.py'], pathex=['.'], binaries=binaries, datas=datas,
    hiddenimports=hiddenimports + ['zq_whatsapp.core.profiles', 'zq_whatsapp.core.proxy', 'zq_whatsapp.core.phone', 'zq_whatsapp.core.contact_store'],
    hookspath=[], hooksconfig={}, runtime_hooks=[], excludes=[], noarchive=False)
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, a.binaries, a.datas, [], name='ZhuoziqiangWhatsApp', debug=False, bootloader_ignore_signals=False, strip=False, upx=True, console=False)
