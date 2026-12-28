import bpy,glob,sys
for f in sorted(glob.glob(sys.argv[-1]+'/*.glb')):
 if not f.split("/")[-1].startswith(("Mallow","Mochi")):continue
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=f,bone_heuristic='BLENDER')
 arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
 print('MODEL',f,len(arm.data.bones))
 for o in bpy.context.scene.objects:
  if o.type=='MESH':
   ws=[sum(g.weight for g in v.groups) for v in o.data.vertices]
   print(o.name,len(ws),min(ws),max(ws),len(o.vertex_groups),len(o.data.shape_keys.key_blocks) if o.data.shape_keys else 0)
 for b in arm.data.bones:
  if '.R' not in b.name and not b.name.startswith(('Middle','Ring','Little')):
   print(b.name,b.parent.name if b.parent else '-',*(round(x,3) for x in b.head_local),'axis',*(round(x,2) for x in b.y_axis))
