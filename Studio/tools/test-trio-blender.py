"""Run in Blender background mode with --python-exit-code 1 -- path-to-GLBs."""
import bpy,sys,math,numpy as np
from pathlib import Path
for name in ['01-Aria','02-Iris','03-Puff']:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(Path(sys.argv[-1])/(name+'.glb')),bone_heuristic='BLENDER')
 arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
 assert len(arm.data.bones)==(56 if 'Aria' in name else 52)
 meshes=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.find_armature()==arm]
 for o in meshes:
  print(o.name,min(sum(g.weight for g in v.groups) for v in o.data.vertices),max(sum(g.weight for g in v.groups) for v in o.data.vertices))
  assert all(abs(sum(g.weight for g in v.groups)-1)<1e-5 for v in o.data.vertices)
  o.animation_data_clear()
  if o.data.shape_keys:o.data.shape_keys.animation_data_clear()
 arm.animation_data_clear()
 for b in arm.pose.bones:b.matrix_basis.identity()
 body=next(o for o in meshes if o.name.startswith('Surface'))
 face=next(o for o in meshes if o.data.shape_keys)
 def coords(o):
  bpy.context.view_layer.update()
  m=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
  a=np.empty(len(m.vertices)*3,dtype=np.float32);m.vertices.foreach_get('co',a)
  assert np.isfinite(a).all()
  return a.reshape(-1,3)
 def flex(joint,obj,deg):
  b=arm.pose.bones[joint]
  b.rotation_mode='XYZ';start=coords(obj);b.rotation_euler.x=math.radians(deg)
  end=coords(obj);b.rotation_euler.x=0
  assert np.linalg.norm(end-start,axis=1).max()>.00005,joint
 for joint in ['Shoulder','UpperArm','Forearm','Hand','Thumb1','Index2','Thigh','Shin','Foot']:
  for side in ['L','R']:flex(joint+'.'+side,body,70 if joint in ['Shin','Forearm'] else 22)
 for joint in ['Hips','Spine','Chest']:flex(joint,body,15)
 if 'Aria' in name:
  pony=next(o for o in meshes if o.name.startswith('Ponytail'))
  for i in range(1,5):flex('Pony.0'+str(i),pony,22)
 keys=face.data.shape_keys.key_blocks
 assert len(keys)==40
 states=set()
 for n in ['Neutral','Happy','Surprised','Angry','Sad','Wink','Laugh','Thinking','Shock']:
  keys[n].value=1;states.add(coords(face).tobytes());keys[n].value=0
 assert len(states)==9
 print('PASS',name,'articulation and nine distinct faces')
