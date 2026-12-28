import bpy,glob,sys
for f in sorted(glob.glob(sys.argv[-1]+'/*.glb')):
 bpy.ops.wm.read_factory_settings(use_empty=True)
 try:bpy.ops.import_scene.gltf(filepath=f)
 except Exception as ex:print('ERROR',f,ex);continue
 print('ASSET',f.split('/')[-1],[(o.name,len(o.data.bones)) for o in bpy.context.scene.objects if o.type=='ARMATURE'],[(o.name,len(o.data.shape_keys.key_blocks) if o.data.shape_keys else 0) for o in bpy.context.scene.objects if o.type=='MESH'][:14])
