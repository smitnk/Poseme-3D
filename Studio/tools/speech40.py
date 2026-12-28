# blender -b -t 3 --python-exit-code 1 -P tools/speech40.py -- ORIGINAL_MODELS WEB
import bpy,os,sys
from pathlib import Path
exec((Path(__file__).parent/'glb40.py').read_text())
src,web=map(Path,sys.argv[-2:])
# width, aperture, tongue rise, top and bottom dental depth, corner lift
poses=dict(A=(.96,1,.05,.22,0,0),E=(1,.62,.18,.34,.08,.02),I=(.94,.39,.04,.5,.18,.01),O=(.51,1.02,.04,0,0,-.09),U=(.41,.67,0,0,0,-.05),L=(.86,.86,.54,.27,0,0),FV=(.86,.32,0,.79,0,-.02),BMP=(1,0,0,0,0,0),QW=(.49,.54,.08,.25,0,-.06),R=(.8,.59,.16,.37,.25,-.04),TH=(.83,.65,.32,.29,.16,0),CH=(.64,.48,0,.4,.34,-.07),CD=(.93,.44,.14,.43,.32,0),AW=(.73,1.1,.02,.18,0,-.07),H=(.82,.74,.08,.12,0,-.03))
def bounds(i):
 a=arr(i);g['accessors'][i].update(min=a.min(0).tolist(),max=a.max(0).tolist())
def make(path):
 load(path)
 node=next((o for o in g['nodes'] if o.get('name')=='Expression'),None)
 if not node:return
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(path.resolve()),import_pack_images=False)
 assert any(o.type=='ARMATURE' and 'Head' in o.data.bones for o in bpy.data.objects)
 s=g['skins'][node['skin']];names=[g['nodes'][j]['name'] for j in s['joints']];head=names.index('Head')
 inv=arr(s['inverseBindMatrices']);isM=path.name.startswith('Mochi')
 if isM:
  delta=.073
  ids=[s['joints'][head]]
  for j in ids:ids.extend(g['nodes'][j].get('children',[]))
  g['nodes'][ids[0]]['translation'][1]+=delta
  for i,j in enumerate(s['joints']):
   if j in ids:inv[i,12:15]-=inv[i,4:7]*delta
  for i,m in enumerate(g['meshes']):
   for pr in m['primitives']:
    a=pr['attributes'];x=arr(a['POSITION']);w=arr(a['WEIGHTS_0']);j=arr(a['JOINTS_0'])
    if i:x[:,1]+=delta
    else:
     u=np.clip((x[:,1]-.846)/.069,0,1)*np.clip((.135-np.abs(x[:,0]))/.04,0,1)
     x[:,1]+=u*delta
     at=u>0
     f=np.clip((x[at,1]-.889)/.064,0,1)
     j[at]=[names.index('Neck'),head,0,0];w[at]=np.stack([1-f,f,f*0,f*0],1)
    w/=w.sum(1)[:,None];bounds(a['POSITION'])
  print('Mochi pivot',-inv[head,13])
 shell=next(n for n in g['nodes'] if 'mesh'in n and 'Head' in n['name'])
 pts=arr(g['meshes'][shell['mesh']]['primitives'][0]['attributes']['POSITION'])
 radius=(pts.max(0)-pts.min(0))*.5
 center=(pts.max(0)+pts.min(0))*.5
 node.setdefault('extras',{})['scalp']=[*(center+inv[head,12:15]).tolist(),*radius.tolist()]
 m=g['meshes'][node['mesh']];pr=m['primitives'][0];attrs=pr['attributes'];x=arr(attrs['POSITION']).copy();N=len(x)
 lens={3621:[893,514,258],2437:[613,354,178]}.get(N,[252]*3);start=N-sum(lens)
 six=N<2400
 old=[arr(t['POSITION']).copy() for t in pr['targets']]
 keys=m['extras']['targetNames'];happy=x+old[keys.index('Happy')];neutral=x+old[keys.index('Neutral')]
 lip=happy[start:];lo=lip.min(0);hi=lip.max(0);cx,cy,_=(hi+lo)/2;rx,ry,_=(hi-lo)/2
 # Follow the native shell in depth using each original vertex's surface clearance.
 def depth(a):
  return center[2]+radius[2]*np.sqrt(np.maximum(.012,1-((a[:,0]-center[0])/radius[0])**2-((a[:,1]-center[1])/radius[1])**2))
 clearance=np.clip(lip[:,2]-depth(lip),.001,.009)
 K=17;extra=4*K
 rest=np.tile(center,(extra,1))
 rest[:,0]=cx+rx*np.tile(np.linspace(-.36,.36,K),4);rest[:,1]=cy;rest[:,2]=depth(rest)-.001
 base=np.vstack([x,rest]).astype('f')
 mesh=bpy.data.meshes.new('Original expression topology')
 idx=arr(pr['indices']).ravel().tolist()
 for row in [N,N+K*2]:
  for j in range(row,row+K-1):idx.extend([j,j+K,j+1,j+1,j+K,j+K+1])
 mesh.from_pydata(base.tolist(),[],np.array(idx).reshape(-1,3).tolist())
 obj=bpy.data.objects.new('Articulation',mesh);bpy.context.collection.objects.link(obj);obj.shape_key_add(name='Basis')
 for attr,i in list(attrs.items()):
  if attr=='POSITION':attrs[attr]=put(base,'VEC3',True);continue
  a=arr(i);v=np.tile(a[-1],(extra,1))
  if attr=='TEXCOORD_0':v[:]=[.74 if six else .37,.5]
  if attr=='NORMAL':v[:]=[0,0,1]
  attrs[attr]=put(np.vstack([a,v]),g['accessors'][i]['type'])
 pr['indices']=put(np.array(idx,'H'),'SCALAR')
 for t,a in zip(pr['targets'],old):t['POSITION']=put(np.vstack([a,np.zeros((extra,3),'f')]),'VEC3',True)
 for name,(width,height,rise,top,bot,lift) in poses.items():
  target=base.copy();mouth=target[start:N]
  target[N:,1]=cy+.45*(1-height)*ry;target[N:,2]=depth(target[N:])-.002
  if height==0:
   mouth[:]=(x+old[keys.index('MBP')])[start:] if six else neutral[start:]
  else:
   rounded=name in ['O','U','QW','AW']
   source=(x+old[keys.index('Surprised')])[start:] if rounded else lip
   origin=(source.max(0)+source.min(0))/2
   span=(source.max(0)-source.min(0))/2
   mouth[:,0]=cx+(source[:,0]-origin[0])*width*rx/span[0]
   mouth[:,1]=cy+(source[:,1]-origin[1])*height*ry/span[1]+ry*(.45*(1-height)+lift*((source[:,0]-origin[0])/span[0])**2)
   tongueMask=arr(attrs["TEXCOORD_0"])[start:N,0] > (.53 if six else .8);mouth[tongueMask,1]+=rise*ry*height*1.5
   z=.0045 if isM else (.003 if radius[0]>.2 else .002)
   mouth[:,2]=depth(mouth)+z+.001*(arr(attrs["TEXCOORD_0"])[start:N,0]>.3)+.001*tongueMask
   for offset,level,sign in [(N,top,1),(N+2*K,bot,-1)]:
    if not level:continue
    q=target[offset:offset+2*K];u=np.linspace(-.68,.68,K)
    q[:,0]=cx+rx*width*np.tile(u,2)
    h=(.64 if sign==1 else .73)-.65*u*u
    q[:,1]=cy+ry*(.45*(1-height)+height*sign*np.r_[h,h-1.3*level*(1-u*u)])
    if sign<0:q[:]=q[::-1].copy();q[:,0]=cx+rx*width*np.tile(u,2)
    q[:,2]=depth(q)+z+.003
  key=obj.shape_key_add(name='Speech_'+name,from_mix=False)
  key.data.foreach_set('co',target.ravel());key.data.foreach_get('co',target.ravel())
  keys.append(key.name);pr['targets'].append({'POSITION':put(target-base,'VEC3',True)})
 m['weights']+=[0]*len(poses)
 if 'weights'in node:node['weights']+=[0]*len(poses)
 for anim in g.get('animations',[]):
  for ch in anim['channels']:
   if ch['target']['path']=='weights' and g['nodes'][ch['target']['node']] is node:
    samp=anim['samplers'][ch['sampler']];a=arr(samp['output']).reshape(-1,39)
    samp['output']=put(np.pad(a,((0,0),(0,len(poses)))).ravel(),'SCALAR')
 save(web/'models'/path.name)
 print('SPEECH',path.name,N,len(keys),start)
for path in sorted(src.glob('*.glb')):make(path)
