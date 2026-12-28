"""python tools/everyday/convert.py /path/to/UAL/files"""
import sys,hashlib,json,csv
from pathlib import Path
here=Path(__file__).resolve().parent
support=here.parent/'shared-extra'
sys.path.insert(0,str(support))
import extra as e
raw=Path(sys.argv[1])
for path,ref in json.loads((support/'assets.json').read_text()).items():
 if path.endswith('.glb'):
  assert hashlib.sha256((raw/path).read_bytes()).hexdigest()==ref['sha256']
web=here.parents[1]/'app/src/main/assets/web'
old={row['source'] for sub in ['shared-extra','reactions'] for row in csv.DictReader((here.parent/sub/'selection.csv').open())}
out=[]
for line in (here/'tracks.txt').read_text().splitlines():
 if line.startswith('#'):
  category,tags=line[1:].split('|')
  continue
 src,name,poseName,fraction,*extra=line.split('|')
 num,track=src.split()
 family='UAL'+num
 source=family+'/'+track
 assert source not in old
 old.add(source)
 duration,frames,_=e.convert_ual(raw/(family+'.glb'),track)
 assert 3<=len(frames)<=60
 i=round(float(fraction)*(len(frames)-1))
 out.append(dict(source=source,name=name,poseName=poseName,category=category,poseIndex=i,loop=track.endswith('_Loop'),duration=round(duration,6),tags=' '.join([tags]+extra),frames=frames))
 print(len(out),name,round(duration,3),flush=True)
for key in ['name','poseName','source']:
 assert len(set(x[key] for x in out))==len(out)
text='// Quaternius UAL 1 and 2 (CC0). See motion-credits.txt and tools/everyday.\nexport const openMotion = [\n'+',\n'.join(json.dumps(x,separators=(',',':'),allow_nan=False) for x in out)+'\n];\n'
Path(sys.argv[2] if len(sys.argv)>2 else web/'open-motion.js').write_text(text)
