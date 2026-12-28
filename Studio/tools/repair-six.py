import struct,numpy as np,json,glob,sys,os
from scipy.spatial.transform import Rotation as R
def load(f):
 global j,data,ns,sk,ids,names,par,world,pos,P,J,W,I
 raw=open(f,'rb').read();n=struct.unpack_from('<I',raw,12)[0];j=json.loads(raw[20:20+n]);data=bytearray(raw[28+n:]);ns=j['nodes'];sk=j['skins'][0];ids=sk['joints'];names=[ns[i]['name'] for i in ids];par={c:i for i,o in enumerate(ns) for c in o.get('children',[])}
 def mat(i):
  o=ns[i];m=np.eye(4);m[:3,3]=o.get('translation',[0]*3);m[:3,:3]=R.from_quat(o.get('rotation',[0,0,0,1])).as_matrix()@np.diag(o.get('scale',[1]*3))
  return mat(par[i])@m if i in par else m
 world=np.stack([mat(i) for i in ids]);pos=world[:,:3,3]
 p=j['meshes'][2]['primitives'][0];P,J,W=[read(p['attributes'][k]) for k in ('POSITION','JOINTS_0','WEIGHTS_0')];I=read(p['indices']).reshape(-1,3)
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
 # Bento has no clavicle influence at either arm seam. Blend only the
 # proximal upper-arm surface toward the clavicle, leaving the box rigid.
 for side in ['L','R']:
  sh=names.index('Shoulder.'+side);arm=names.index('UpperArm.'+side)
  if B[:,sh].sum()>0:continue
  reach=np.linalg.norm(pos[names.index('Forearm.'+side)]-pos[arm])
  radius=np.linalg.norm(np.unique(P,axis=0)-pos[arm],axis=1)/reach
  fraction=.46*np.clip(1-(radius/.58)**2,0,1)**2
  delta=B[:,arm]*fraction
  B[:,arm]-=delta;B[:,sh]+=delta
 for _ in range(2):
  neighbour=(A@B)/np.maximum(1,A.sum(1).A)
  factor=np.clip(1.6*(1-B.max(1))+abs(B-neighbour).sum(1),0,.38)
  B+=(neighbour-B)*factor[:,None]
 def sparse(x):
  k=np.argsort(-x,axis=1)[:,:4];w=np.take_along_axis(x,k,1);w[w<.0003]=0;w/=w.sum(1,keepdims=True)
  return k,w
 changed=np.count_nonzero(np.max(abs(B-start),axis=1)>.001)
 J[:],W[:]=[x[ui] for x in sparse(B)]
 assert np.allclose(W.sum(1),1) and W.min()>=0
 assert all(W[J==i].sum()>.05 for i in range(1,len(ids)))
 for m in j['meshes'][:2]:
  w=read(m['primitives'][0]['attributes']['WEIGHTS_0']);w/=w.sum(1,keepdims=True)
 key=f.stem.split('-')[1].lower()
 j['asset'].setdefault('extras',{})['posemeCast']=key
 raw=json.dumps(j,separators=(',',':')).encode();raw+=b' '*(-len(raw)%4)
 out.mkdir(exist_ok=True)
 (out/f.name).write_bytes(struct.pack('<4s4I',b'glTF',2,28+len(data)+len(raw),len(raw),0x4e4f534a)+raw+struct.pack('<I4s',len(data),b'BIN\0')+data)
 print(key,len(ids),changed,'bind residual',err,abs(matrices@inv-np.eye(4)).max())
if __name__=='__main__':
 for f in sorted(Path(sys.argv[1]).glob('0[1-6]-*.glb')):repair(f,Path(sys.argv[2]))
