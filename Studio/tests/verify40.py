import bpy,sys
from pathlib import Path
w=Path(sys.argv[-1])
for m in sorted((w/'models').glob('*.glb')):
 if not m.name.startswith(('0','Mallow','Mochi')):continue
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(m.resolve()))
 obj=next(o for o in bpy.data.objects if o.type=='MESH' and o.data.shape_keys)
 keys=obj.data.shape_keys.key_blocks
 assert len(keys)==55
 assert len([k for k in keys if k.name.startswith('Speech_')])==15
 a=next(o for o in bpy.data.objects if o.type=='ARMATURE')
 assert a.data.bones['Head'].parent.name=='Neck'
 for k in ['A','BMP','O','TH']:
  keys['Speech_'+k].value=1
  bpy.context.view_layer.update()
  keys['Speech_'+k].value=0
 print('PASS',m.name)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str((w/'hair.glb').resolve()))
assert len([o for o in bpy.data.objects if o.type=='MESH'])==47
print('PASS hair')
