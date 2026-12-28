"""Rebuild web payload in the signed 3.9 shell. Re-sign the unsigned output with apksigner."""
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED,ZIP_STORED
import struct,sys
root=Path(__file__).resolve().parents[1]/'app/src/main/assets/web'
with ZipFile(sys.argv[1]) as base, ZipFile('Poseme-4.0-unsigned.apk','w') as z:
 def put(n,b,store):
  i=ZipInfo(n)
  if store:
   pad=(-z.fp.tell()-30-len(n.encode()))%4
   if pad:i.extra=struct.pack('<HH',0xaaaa,pad)+bytes(pad)
  z.writestr(i,b,compress_type=ZIP_STORED if store else ZIP_DEFLATED,compresslevel=3)
 for i in base.infolist():
  n=i.filename
  if n.startswith(('assets/web/','META-INF/')):continue
  b=base.read(i)
  if n=='AndroidManifest.xml':
   for a,r in [('3.9','4.0'),('studio38','studio40')]:
    assert a.encode('utf-16le') in b
    b=b.replace(a.encode('utf-16le'),r.encode('utf-16le'))
   pattern=b'\x08\0\0\x10\x15\0\0\0'
   assert b.count(pattern)==1
   b=b.replace(pattern,b'\x08\0\0\x10\x16\0\0\0')
  put(n,b,i.compress_type==ZIP_STORED)
 for p in sorted(root.rglob('*')):
  if p.is_file():put('assets/web/'+str(p.relative_to(root)),p.read_bytes(),False)
