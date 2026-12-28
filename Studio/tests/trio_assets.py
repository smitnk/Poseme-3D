"""Compare artist streams against a directory of three original GLBs."""
import sys,struct,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'app/src/main/assets/web/models'
def streams(f):
 raw=f.read_bytes()
 n=struct.unpack_from('<I',raw,12)[0]
 j=json.loads(raw[20:20+n])
 binary=raw[28+n:]
 def view(i):
  v=j['bufferViews'][i]
  start=v.get('byteOffset',0)
  return binary[start:start+v['byteLength']]
 access=lambda i:view(j['accessors'][i]['bufferView'])
 keep=[j['materials'],j['textures'],j['meshes'],j['skins'],[(o.get('name'),o.get('children'),o.get('translation')) for o in j['nodes']]]
 for im in j['images']:keep.append(view(im['bufferView']))
 for mesh in j['meshes']:
  for p in mesh['primitives']:
   keep.append(access(p['indices']))
   keep.extend(access(i) for key,i in p['attributes'].items() if not key.startswith(('JOINTS','WEIGHTS')))
   for target in p.get('targets',[]):keep.extend(access(i) for i in target.values())
 return keep
files=sorted(Path(sys.argv[1]).glob('0[1-6]-*.glb'))
assert len(files)==3
for f in files:
 assert streams(f)==streams(root/f.name),f.name
 print(f.name,'original geometry, hierarchy, textures, materials and morphs preserved')
