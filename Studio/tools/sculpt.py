"""Blender background script. Preserve vertex ordering of authored face islands.
Export shape keys directly to glTF accessors so skin-index correspondence survives."""
import bpy,numpy as np,json,base64,struct,math
from pathlib import Path
root=Path(__file__).resolve().parents[1]
out=root/'app/src/main/assets/web/rigs'
out.mkdir(exist_ok=True)
F=json.loads((root/'app/src/main/assets/web/face-fits.js').read_text().split('=',1)[1].strip()[:-1])
D=json.load(open('groups.json'))
for t,a in json.loads((root/'app/src/main/assets/web/face-bind.js').read_text().split('=',1)[1].strip()[:-1]).items():D[t]['local']=a['local']
bpy.ops.wm.read_factory_settings(use_empty=True)
def build(name,d):
 f=F[name];local=np.array(d['local']).reshape(4,4).T
 m=np.linalg.solve(local,np.array(f['matrix']).reshape(4,4).T)
 grid=np.frombuffer(base64.b64decode(f['map']),dtype='u1').reshape(33,33)*m[2,2]+m[2,3]
 def project(x,y):
  u,v=np.clip((x+1)*16,0,31.999),np.clip((y+1)*16,0,31.999)
  i,j=u.astype(int),v.astype(int);u-=i;v-=j
  return (1-v)*((1-u)*grid[j,i]+u*grid[j,i+1])+v*((1-u)*grid[j+1,i]+u*grid[j+1,i+1])
 brown=name.startswith(('mallow','mochi','biscuit'))
 ink='433029' if brown else '191520'
 white='fff9e9'
 if name=='pico':ink,white='a1ffcd','193f36'
 if name=='pico':white='e2fff4'
 rgb={'rim':ink,'eye':'173d35' if name=='pico' else white,'iris':ink,'brow':ink,'glint':'ffffff','lip':ink,'inside':'451b27','tongue':'ea777c','tooth':white,'tear':'7accff','blush':'ef8583','shine':'ffeaa0','mark':'f7aa81'}
 V=d.get('xyz',[]);V=[p[:] for p in V];T=d.get('tri',[])[:];kind=[];side=[]
 orig=len(V)
 if orig:
  count=(max(d['part'])-2)//2
  layout={3:['rim','iris','brow'],4:['rim','eye','iris','brow'],7:['rim','eye','iris','glint','brow','mark','mark']}[count]
  for i in d['part']:
   kind.append(layout[i%count] if i<2*count else ['lip','inside','tongue'][i-2*count])
   side.append(1 if i<count else -1 if i<2*count else 0)
 def oval(k,s,x,y,w,h,z=.012,segments=20,arc=0):
  start=len(V)
  for j in range(7):
   t=np.pi*(j+.001)/6.002
   for a in range(segments):
    u,v=math.cos(a*math.tau/segments)*math.sin(t),math.sin(a*math.tau/segments)*math.sin(t)
    V.append([x+w*u,y+h*v+arc*u*u,z*math.cos(t)]);kind.append(k);side.append(s)
    if j:
     i=start+j*segments+a;q=start+j*segments+(a+1)%segments
     T.extend([i-segments,i,q,q,q-segments,i-segments])
 if not orig:
  for s in [1,-1]:
   x=s*.41;y=.23
   w,h=(.185,.308) if name in ['biscuit','poseme','chibi','female','blob','chibigirl','snowbuddy','pico'] else (.305,.35)
   oval('rim',s,x,y,w,h);oval('eye',s,x,y,w*.86,h*.91);oval('iris',s,x,y,w*.48,h*.61)
   oval('glint',s,x-.026,y+.07,.027,.034,.004,10)
   oval('brow',s,x,y+h+.135,w*.91,.028,.009,16,-.064)
  oval('lip',0,0,-.53,.57,.245,.012,36,.105)
  oval('inside',0,0,-.53,.53,.206,.009,36,.105)
  oval('tongue',0,0,-.64,.31,.075,.004,24)
 if orig and count==3:
  for s in [1,-1]:
   x,y,_=np.mean([p for p,k,b in zip(V,kind,side) if k=='rim' and b==s],axis=0)
   oval('eye',s,x,y,.09,.29,.009)
 if name in ('bento','loop'):rgb['eye']='493949';rgb['iris']=white
 for i in range(-3,4):oval('tooth',0,i*.113,-.44-.035*(i/3)**2,.055,.076,.007,10)
 for s in [1,-1]:
  oval('tear',s,s*.66,-.20,.039,.096,.014,12)
  oval('blush',s,s*.66,-.19,.12,.045,.01,16)
  oval('shine',s,s*.41,.2,.084,.084,.006,20)
  start=len(V)
  for i in range(65):
   t=i/64*math.tau*2.45
   for off in [-.014,.014]:
    rad=.014+i/64*.19+off
    V.append([rad*math.cos(t),rad*math.sin(t),0]);kind.append('spiral');side.append(s)
   if i:
    j=start+i*2;T.extend([j-2,j-1,j,j,j-1,j+1])
  oval('bag',s,s*.41,-.12,.18,.025,.005,12,.055)
  oval('sweat',s,s*.78,.03,.042,.086,.006,12)
  oval('line',s,s*.62,-.18,.018,.066,.004,10)
 oval('drop',0,.14,-.81,.036,.095,.005,12)
 rgb.update(spiral=ink,bag='715774',sweat='74d6ff',line='b76755',drop='9cdcfd')
 V=np.array(V);K=np.array(kind);S=np.array(side);P=V.copy()
 # Parameterize original islands independently to keep outlines and inset elements coherent.
 Z={'rim':.011,'eye':.024,'iris':.038,'glint':.052,'brow':.016,'lip':.012,'inside':.025,'tongue':.04,'tooth':.048,'tear':.054,'blush':.018,'shine':.065,'mark':.016}
 Z.update(spiral=.044,bag=.023,sweat=.044,line=.039,drop=.046)
 for k in Z:
  ix=K==k
  P[ix,2]=Z[k]+np.where(np.arange(len(P))[ix]<orig,0,V[ix,2]*.52)
 if orig:
  for s in (1,-1):
   # Preserve the shape of the eyes and brows while leaving room for extremes.
   q=(S==s)&np.isin(K,['rim','eye','iris','brow','glint'])
   P[q,1]=P[q,1]*.84+.02
   eye=(S==s)&(K=='rim')
   if count==3:
    q=(S==s)&(K=='eye');P[q,1]=P[eye,1].mean()+(P[q,1]-P[q,1].mean())*.8
  for k,w,h,y in [('lip',.59,.24,-.53),('inside',.54,.197,-.53),('tongue',.31,.067,-.651)]:
   q=K==k
   for j,r,ctr in [(0,w,0),(1,h,y)]:
    a=P[q,j];P[q,j]=ctr+(a-(min(a)+max(a))/2)*2*r/max(.001,np.ptp(a))
  # The seven outlined characters have annular whites around the rest pupil.
  # Close the inner ring before moving the pupil. Reopen the original collapsed
  # lip loops so Jaw can move from a continuous lip line to a full aperture.
  def ring(k,s,N,R,rx,ry,cx,cy,inner):
   ids=np.flatnonzero((K==k)&(S==s))
   if len(ids)<R*N:return
   for j in range(R):
    ii=ids[j*N:(j+1)*N];r=1-(1-inner)*j/(R-1)
    a=-np.arange(N)*math.tau/N
    P[ii,0]=cx+rx*r*np.cos(a);P[ii,1]=cy+ry*r*np.sin(a)
   if len(ids)>N*R:P[ids[N*R:],:2]=[cx,cy]
   elif k!='lip':
    for i in range(1,N-1):T.extend([int(ii[0]),int(ii[i]),int(ii[i+1])])
  if len(P[K=='lip']) in [484,704]:
   N=len(P[K=='lip'])//11
   ring('lip',0,N,11,.59,.245,0,-.53,.82)
   ring('inside',0,N,10,.542,.21,0,-.53,.055)
   ring('tongue',0,N,5,.295,.065,0,-.65,.15)
   for side1 in [-1,1]:
    q=(K=='rim')&(S==side1);b=P[q,:2]
    x,y=(b.min(0)+b.max(0))/2;rw,rh=np.ptp(b,0)/2
    ring('eye',side1,len(b)//5,9,rw*.887,rh*.907,x,y,.055)
  else:
   for k,w,h,cy in [('lip',.565,.246,-.53),('inside',.52,.201,-.53),('tongue',.283,.068,-.65)]:
    ring(k,0,36,7,w,h,0,cy,.1)
 keys={}
 def add(n,q,x=0,y=0,z=0):
  a=keys.setdefault(n,np.zeros_like(P))
  for j,v in enumerate((x,y,z)):a[q,j]=v
 def geom(A):
  x,y,z=A.T
  return np.column_stack((x,y,z+project(x,y)))
 for s,suffix in [(1,'.L'),(-1,'.R')]:
  def sel(*ks):return (S==s)&np.isin(K,ks)
  q=sel('rim');xy=P[q,:2];x,y=(xy.min(0)+xy.max(0))/2;w,h=np.ptp(xy,0)/2
  q=sel('iris');p=(P[q,:2].min(0)+P[q,:2].max(0))/2
  moving=sel('iris','glint','shine')
  P[moving&(K!='shine'),:2]+=[x-p[0],y-p[1]]
  a=sel('shine');P[a,:2]+=[x-s*.41,y-.2]
  a=sel('iris','glint')
  scale=min(1,w*.54/max(.01,np.ptp(P[q,0])/2),h*.63/max(.01,np.ptp(P[q,1])/2))
  P[a,:2]=[x,y]+(P[a,:2]-[x,y])*scale
  eye=sel('rim','eye','iris','glint','shine')
  add('Lid'+suffix,eye,y=P[eye,1]-y)
  add('Width'+suffix,eye,x=P[eye,0]-x)
  add('Slant'+suffix,eye,y=s*(P[eye,0]-x))
  add('Arch'+suffix,eye,y=(1-((P[eye,0]-x)/w)**2)*h)
  add('GazeX'+suffix,moving,x=w)
  add('GazeY'+suffix,moving,y=h)
  add('IrisX'+suffix,moving,x=P[moving,0]-x)
  add('IrisY'+suffix,moving,y=P[moving,1]-y)
  q=sel('brow');add('Brow'+suffix,q,y=.18);add('Tilt'+suffix,q,y=s*(P[q,0]-P[q,0].mean()))
  q=sel('iris');u=(P[q,0]-x)/w;v=(P[q,1]-y)/h
  add('Heart'+suffix,q,y=.19*h*(2*np.abs(u)-.42))
  a=sel('shine');r=P[a,:2]-[x,y];r[1::2]*=.41;P[a,:2]=[x,y]+r
  add('Star'+suffix,a,z=.12);P[a,2]-=.12
  a=sel('spiral');P[a,0]=x+P[a,0]*w*3;P[a,1]=y+P[a,1]*h*3
  add('Spiral'+suffix,a,z=.16);P[a,2]-=.16
  a=sel('bag');P[a,0]+=x-s*.41;P[a,1]+=y-.2
  a=sel('line');P[a,0]+=s*(P[a,1]+.18)*.33
  add('Hide'+suffix,sel('iris','glint'),z=-.12)
  add('Close'+suffix,sel('eye'),z=-.10)
 q=np.isin(K,['lip','inside','tongue','tooth'])
 add('Width',q,x=P[q,0]);add('Jaw',q,y=P[q,1]+.53)
 add('Smile',q,y=(P[q,0]/.59)**2-.42);add('Skew',q,y=P[q,0])
 add('Quiver',q,y=np.cos(10*P[q,0]))
 for k,n in [('tooth','Teeth'),('tongue','Tongue'),('tear','Tears'),('blush','Blush'),('sweat','Sweat'),('line','Streak'),('drop','Drool'),('bag','Shadow')]:
  a=K==k;P[a,2]-=.14;add(n,a,z=.14)
 a=K=='tooth';add('Fang',a,y=np.minimum(P[a,1]+.44,0)*1.22)
 add('Seal',K=='inside',z=-.1)
 # Blender shape keys use the same point order as the GLB. The serializer
 # excludes zero deltas with sparse glTF accessors.
 B=geom(P);mesh=bpy.data.meshes.new(name);mesh.from_pydata(B.tolist(),[],np.array(T).reshape(-1,3).tolist())
 ob=bpy.data.objects.new(name,mesh);bpy.context.scene.collection.objects.link(ob)
 ob.shape_key_add(name='Basis')
 for n,a in keys.items():
  key=ob.shape_key_add(name=n,from_mix=False);key.slider_min=-2;key.slider_max=2
  key.data.foreach_set('co',geom(P+a).astype('f').ravel())
 colors=np.array([list(bytes.fromhex(rgb[k])) for k in K])/255
 colors=np.where(colors<=.04045,colors/12.92,((colors+.055)/1.055)**2.4)
 pack(name,ob,B,colors,T,local,orig)
 bpy.data.objects.remove(ob,do_unlink=True);bpy.data.meshes.remove(mesh)
def pack(name,ob,B,C,T,M,orig):
 buf=bytearray();views=[];acc=[]
 def view(a):
  b=a.tobytes();views.append(dict(buffer=0,byteOffset=len(buf),byteLength=len(b)));buf.extend(b);buf.extend(bytes(-len(buf)%4));return len(views)-1
 def store(a,idx=False,sparse=False):
  a=np.array(a,dtype='H' if idx else 'f');d=dict(count=len(a),componentType=5123 if idx else 5126,type='SCALAR' if idx else 'VEC3',min=a.reshape(len(a),-1).min(0).tolist(),max=a.reshape(len(a),-1).max(0).tolist())
  if sparse:
   i=np.flatnonzero(np.any(a!=0,axis=1)).astype('H')
   assert len(i)>0
   d['sparse']=dict(count=len(i),indices=dict(bufferView=view(i),componentType=5123),values=dict(bufferView=view(a[i])))
  else:d['bufferView']=view(a)
  acc.append(d);return len(acc)-1
 keys=list(ob.data.shape_keys.key_blocks)[1:];pr=dict(attributes=dict(POSITION=store(B),COLOR_0=store(C)),indices=store(T,True),material=0,targets=[])
 for k in keys:
  a=np.empty(B.shape,'f');k.data.foreach_get('co',a.ravel());pr['targets'].append(dict(POSITION=store(a-B.astype('f'),sparse=True)))
 doc=dict(asset=dict(version='2.0',generator='Blender '+bpy.app.version_string+' / Poseme'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0,name=name+'Rig',matrix=M.T.flatten().tolist(),extras=dict(originalVertices=orig))],meshes=[dict(primitives=[pr],weights=[0]*len(keys),extras=dict(targetNames=[k.name for k in keys]))],materials=[dict(doubleSided=True,extensions=dict(KHR_materials_unlit={}))],extensionsUsed=['KHR_materials_unlit'],buffers=[dict(byteLength=len(buf))],bufferViews=views,accessors=acc)
 b=json.dumps(doc,separators=(',',':'),allow_nan=False).encode();b+=b' '*(-len(b)%4)
 (out/(name+'.glb')).write_bytes(struct.pack('<4sIII4s',b'glTF',2,len(b)+len(buf)+28,len(b),b'JSON')+b+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
 print(name,orig,len(B),len(keys),flush=True)
for n,d in D.items():build(n,d)
