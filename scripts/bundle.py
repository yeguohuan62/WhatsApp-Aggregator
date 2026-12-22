"""Prepare the portable Windows runtime before electron-builder runs."""
import pathlib, subprocess, sys, zipfile, shutil, tempfile, json
root = pathlib.Path('offline').resolve()
root.mkdir(exist_ok=True)
cache = pathlib.Path('.downloads')
cache.mkdir(exist_ok=True)

def fetch(url):
    dest = cache / url.split('/')[-1]
    if not zipfile.is_zipfile(dest):
        if dest.exists() and dest.stat().st_size == 0:
            dest.unlink()
        subprocess.run(['curl.exe','-fL','--retry','4','-C','-','-o',str(dest),url],check=True)
    with zipfile.ZipFile(dest) as z:
        z.extractall(root)
    return dest

print('1/4 Python', flush=True)
fetch('https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip')
print('2/4 CPU runtime', flush=True)
subprocess.run([sys.executable,'-m','pip','install','--target',str(root),'--upgrade','--only-binary=:all:',
                '--python-version','3.11','--platform','win_amd64','--implementation','cp','--abi','cp311',
                'sacremoses==0.1.1','subword-nmt==0.3.8','ctranslate2==4.6.0','sentencepiece==0.2.1','numpy==1.26.4','pyyaml==6.0.2','setuptools==78.1.1'],check=True)
for n,pair in enumerate(['es_en','en_zh'],3):
    print(f'{n}/4 {pair}',flush=True)
    fetch(f'https://argos-net.com/v1/translate-{pair}-1_9.argosmodel')
shutil.copy('src/portable.py',root)
with tempfile.TemporaryDirectory() as d:
    result = subprocess.run([root/'python.exe',root/'portable.py'],cwd=d,
        input=json.dumps({'text':'Hola, buenos días. ¿Cómo estás?'}),encoding='utf-8',capture_output=True,timeout=90)
    print(result.stderr.encode('ascii','replace'), result.stdout.encode('ascii','replace'))
    if result.returncode or '▁' in json.loads(result.stdout)['translation'] or not any('\u4e00' <= c <= '\u9fff' for c in json.loads(result.stdout)['translation']):
        raise RuntimeError('Offline translation failed')
