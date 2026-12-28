"""Measure skin edge distortion with independent local rotations in Blender."""
import bpy,sys,math,numpy as np
from pathlib import Path
for path in sys.argv[sys.argv.index('--')+1:]:
 for name in ['01-Aria','02-Iris','03-Puff']:
  bpy.ops.wm.read_factory_settings(use_empty=True)
  bpy.ops.import_scene.gltf(filepath=str(Path(path)/(name+'.glb')),bone_heuristic='BLENDER')
  arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
  body=next(o for o in bpy.context.scene.objects if o.name.startswith('Surface'))
  arm.animation_data_clear()
  for b in arm.pose.bones:b.matrix_basis.identity()
  ix=np.empty(len(body.data.edges)*2,dtype=np.int32)
  body.data.edges.foreach_get('vertices',ix)
  i,j=ix.reshape(-1,2).T
  def lengths():
   bpy.context.view_layer.update()
   m=body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
   v=np.empty(len(m.vertices)*3,dtype=np.float32);m.vertices.foreach_get('co',v)
   a=v.reshape(-1,3)
   return np.linalg.norm(a[i]-a[j],axis=1)
  rest=lengths()
  result=[]
  for joint,deg in [('UpperArm',68),('Forearm',90),('Hand',45),('Index1',44),('Thigh',76),('Shin',85),('Foot',28)]:
   b=arm.pose.bones[joint+'.L'];b.rotation_mode='XYZ'
   b.rotation_euler.x=math.radians(deg)
   ratio=lengths()[rest>1e-5]/rest[rest>1e-5]
   assert np.isfinite(ratio).all()
   result.append((joint,round(float(abs(np.log(np.maximum(ratio,.0001))).mean()),5),round(float(ratio.max()),2)))
   b.rotation_euler.x=0
  print('TEST',path,name,result)
