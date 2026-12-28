# Keep authored vertex order and strip only superseded accessors / buffer views.
from pathlib import Path
exec((Path(__file__).parent/'glb40.py').read_text())
for path in Path(sys.argv[-1]).glob('*.glb'):
 load(path)
 if not any('Speech_A' in m.get('extras',{}).get('targetNames',[]) for m in g['meshes']):continue
 refs=[]
 for m in g['meshes']:
  for p in m['primitives']:
   if 'indices'in p:refs.append((p,'indices'))
   for attrs in [p['attributes']]+p.get('targets',[]):refs.extend((attrs,k) for k in attrs)
 for a in g.get('animations',[]):
  for s in a['samplers']:refs.extend([(s,'input'),(s,'output')])
 for s in g['skins']:refs.append((s,'inverseBindMatrices'))
 old=g['accessors'];fresh={};g['accessors']=[]
 for t,k in refs:
  i=t[k]
  if i not in fresh:fresh[i]=len(fresh);g['accessors'].append(old[i])
  t[k]=fresh[i]
 views=g['bufferViews'];g['bufferViews']=[];buf=b;b=bytearray();fresh={}
 for a in g['accessors']+g['images']:
  assert 'sparse' not in a
  if 'bufferView' not in a:continue
  i=a['bufferView']
  if i not in fresh:
   v=views[i].copy();off=v.get('byteOffset',0)
   b.extend(bytes(-len(b)%4));v['byteOffset']=len(b);b.extend(buf[off:off+v['byteLength']])
   fresh[i]=len(fresh);g['bufferViews'].append(v)
  a['bufferView']=fresh[i]
 save(path)
