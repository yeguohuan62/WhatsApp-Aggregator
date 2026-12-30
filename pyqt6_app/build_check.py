from pathlib import Path

ROOT = Path(__file__).resolve().parent
required = [
    ROOT / 'main.py', ROOT / 'account_process.py', ROOT / 'requirements.txt',
    ROOT / 'pyinstaller.spec', ROOT / 'account_process.spec',
    ROOT / 'zq_whatsapp' / 'core' / 'profiles.py',
    ROOT / 'zq_whatsapp' / 'core' / 'account_process_manager.py',
]
missing = [str(path.relative_to(ROOT)) for path in required if not path.exists()]
if missing:
    raise SystemExit('Missing build files: ' + ', '.join(missing))
print(f'PyQt6 build check passed: {len(required)} files present')
