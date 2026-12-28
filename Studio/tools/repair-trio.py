import struct,numpy as np,json,glob,sys,os
from scipy.spatial.transform import Rotation as R
def load(f):
 global j,data,ns,sk,ids,names,par,world,pos,P,J,W,I
 raw=open(f,'rb').read();n=struct.unpack_from('<I',raw,12)[0];j=json.loads(raw[20:20+n]);data=bytearray(raw[28+n:]);ns=j['nodes'];sk=j['skins'][0];ids=sk['joints'];names=[ns[i]['name'] for i in ids];par={c:i for i,o in enumerate(ns) for c in o.get('children',[])}
 def mat(i):
  o=ns[i];m=np.eye(4);m[:3,3]=o.get('translation',[0]*3);m[:3,:3]=R.from_quat(o.get('rotation',[0,0,0,1])).as_matrix()@np.diag(o.get('scale',[1]*3))
  return mat(par[i])@m if i in par else m
 world=np.stack([mat(i) for i in ids]);pos=world[:,:3,3]
def read(k):
 a=j['accessors'][k];b=j['bufferViews'][a['bufferView']];return np.frombuffer(data,{5126:'<f',5121:'B',5123:'<u2',5125:'<u4'}[a['componentType']],a['count']*dict(VEC3=3,VEC4=4,MAT4=16,SCALAR=1,VEC2=2)[a['type']],b.get('byteOffset',0)+a.get('byteOffset',0)).reshape(a['count'],-1)
# Preserve unedited GLB streams including all facial shapes and artist tracks.
from pathlib import Path
from scipy.sparse import coo_matrix
def repair(f,out):
 load(f)
 for i in ids:
  node=ns[i]
  if 'rotation' in node:node['rotation']=R.from_quat(node['rotation']).as_quat().tolist()
  if np.allclose(node.get('scale',[1]*3),1,atol=2e-5):node.pop('scale',None)
 # Recompose from the cleaned local transforms in actual parent order.
 def bind(i):
  o=ns[i];m=np.eye(4);m[:3,:3]=R.from_quat(o.get('rotation',[0,0,0,1])).as_matrix()@np.diag(o.get('scale',[1]*3));m[:3,3]=o.get('translation',[0]*3)
  return bind(par[i])@m if i in par else m
 matrices=np.array([bind(i) for i in ids])
 inv=read(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
 err=abs(matrices@inv-np.eye(4)).max()
 inv[:]=np.linalg.inv(matrices)
 assert abs(matrices@inv-np.eye(4)).max()<1e-6
 for a in j['animations']:
  for ch in a['channels']:
   if ch['target']['path']!='rotation':continue
   samp=a['samplers'][ch['sampler']]
   assert samp.get('interpolation','LINEAR')=='LINEAR'
   q=read(samp['output']);q/=np.linalg.norm(q,axis=1)[:,None]
   signs=np.where((q[1:]*q[:-1]).sum(1)<0,-1,1)
   q[1:]*=np.cumprod(signs)[:,None]
 # Validate rest axes and preserve authored rolls.
 for side in ['.L','.R']:
  for chain in [['UpperArm','Forearm','Hand'],['Thigh','Shin','Foot']]+[[n+'1',n+'2',n+'3'] for n in ('Index','Little','Middle','Ring','Thumb')]:
   for x,y in zip(chain,chain[1:]):
    a,c=names.index(x+side),names.index(y+side)
    v=pos[c]-pos[a]
    assert par[ids[c]]==ids[a] and np.dot(v/np.linalg.norm(v),world[a,:3,1])>.99
 # Work across material seams on the body, keeping the rigid shell, ponytail
 # and expression geometry completely separate.
 parts=j['meshes'][-1]['primitives']
 cols=[[read(p['attributes'][n]) for p in parts] for n in ['POSITION','JOINTS_0','WEIGHTS_0']]
 P,J,W=map(np.concatenate,cols)
 offsets=np.cumsum([0]+[len(x) for x in cols[0]])
 I=np.concatenate([read(p['indices']).astype(int).reshape(-1,3)+o for p,o in zip(parts,offsets)])
 # Restrict smoothing to the surface's real triangle neighbours; no bleed
 # to adjacent fingers or opposite thighs. Weld UV splits for the solve.
 _,ui=np.unique(P,axis=0,return_inverse=True);ui=ui.reshape(-1)
 tri=ui[I];src=tri.ravel();dst=np.roll(tri,-1,axis=1).ravel()
 A=coo_matrix((np.ones(len(src)),(src,dst)),shape=(ui.max()+1,)*2).tocsr()
 A=A+A.T;A.data[:]=1
 B=np.zeros((len(A.indptr)-1,len(ids)))
 np.add.at(B,(ui[:,None],J),W)
 B/=B.sum(1,keepdims=True)
 start=B.copy()
 points=np.unique(P,axis=0)
 def taper(child,parent,dist):
  m=names.index(child);n=names.index(parent)
  direction=pos[m]-pos[n]
  along=(points-pos[m])@direction/(direction@direction)
  u=np.clip(-along/dist,0,1)
  removed=B[:,m]*u*u*(3-2*u)
  B[:,m]-=removed;B[:,n]+=removed
  return int(np.count_nonzero(removed>.001))
 for side in ['.L','.R']:
  print(f.stem,side,'wrist taper',taper('Hand'+side,'Forearm'+side,{'01-Aria':.62,'02-Iris':.8,'03-Puff':.96}[f.stem]))
  # Keep upper torso vertices anchored when flexing the hip.
  thigh=names.index('Thigh'+side)
  leg=np.linalg.norm(pos[thigh]-pos[names.index('Shin'+side)])
  u=np.clip((points[:,1]-pos[thigh,1])/(.31*leg),0,1)
  delta=B[:,thigh]*u*u*(3-2*u)
  B[:,thigh]-=delta;B[:,names.index('Hips')]+=delta
 for _ in range(6):
  neighbour=(A@B)/np.maximum(1,A.sum(1).A)
  factor=np.clip(1.6*(1-B.max(1))+abs(B-neighbour).sum(1),0,.36)
  B+=(neighbour-B)*factor[:,None]
 def sparse(x):
  k=np.argsort(-x,axis=1)[:,:4];w=np.take_along_axis(x,k,1);w[w<.0003]=0;w/=w.sum(1,keepdims=True)
  return k,w
 changed=np.count_nonzero(np.max(abs(B-start),axis=1)>.001)
 J[:],W[:]=[x[ui] for x in sparse(B)]
 assert np.allclose(W.sum(1),1) and W.min()>=0
 for idx,(joints,weights) in enumerate(zip(cols[1],cols[2])):
  sub=slice(offsets[idx],offsets[idx+1])
  joints[:]=J[sub];weights[:]=W[sub]
 total=np.zeros(len(ids))
 for m in j['meshes']:
  for p in m['primitives']:
   a=p['attributes'];w=read(a['WEIGHTS_0']);ix=read(a['JOINTS_0'])
   assert np.all(w>=0) and w.sum(1).min()>0 and ix.max()<len(ids)
   w/=w.sum(1,keepdims=True)
   total+=np.bincount(ix.ravel(),w.ravel(),minlength=len(ids))
 assert min(total[1:])>.05
 key=f.stem.split('-')[1].lower()
 j['asset'].setdefault('extras',{})['posemeCast']=key
 raw=json.dumps(j,separators=(',',':')).encode();raw+=b' '*(-len(raw)%4)
 out.mkdir(exist_ok=True)
 (out/f.name).write_bytes(struct.pack('<4s4I',b'glTF',2,28+len(data)+len(raw),len(raw),0x4e4f534a)+raw+struct.pack('<I4s',len(data),b'BIN\0')+data)
 print(key,len(ids),changed,'bind residual',err,abs(matrices@inv-np.eye(4)).max())
if __name__=='__main__':
 for name in ['01-Aria','02-Iris','03-Puff']:repair(Path(sys.argv[1])/(name+'.glb'),Path(sys.argv[2]))
