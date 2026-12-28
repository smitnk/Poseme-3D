import hashlib,sys,zipfile
from pathlib import Path
apk,src=sys.argv[1:]
def sha(b): return hashlib.sha256(b).hexdigest()
with zipfile.ZipFile(apk) as a,zipfile.ZipFile(src) as s:
 assert not a.testzip() and not s.testzip(),'archive CRC failure'
 apkfiles={n for n in a.namelist() if n.startswith('assets/web/') and not n.endswith('/')}
 sf={}
 for n in s.namelist():
  if not n.endswith('/') and '/app/src/main/assets/web/' in '/'+n:
   sf['assets/web/'+n.split('/app/src/main/assets/web/',1)[1]]=n
 assert set(sf)==apkfiles, (set(sf)-apkfiles,apkfiles-set(sf))
 for n in sorted(apkfiles):
  assert a.read(n)==s.read(sf[n]),f'APK/source mismatch {n}'
 assert 'classes.dex' in a.namelist()
 for n in ['assets/web/index.html','assets/web/studio.js']:
  assert n in apkfiles
 biscuit=[n for n in apkfiles if n.lower().endswith('/models/biscuit.glb')]
 assert len(biscuit)==1 and sha(a.read(biscuit[0]))=='8d02d8398327205b3b7a1b0781c4a3e70e644f601889c5d3c68dd9fddec8690f','Biscuit is not the original exact binary'
 assert any('license' in f.lower() or 'notice' in f.lower() for f in apkfiles)
 assert not any('/.git/' in '/'+n or n.lower().endswith(('.jks','.keystore')) for n in s.namelist()),'private signing/VCS material in source'
 print(f'PASS hashes match for all {len(apkfiles)} packaged editor assets; exact original Biscuit is bundled')
 print('APK',Path(apk).stat().st_size,sha(Path(apk).read_bytes()))
 print('ZIP',Path(src).stat().st_size,sha(Path(src).read_bytes()))
