# Blender -Z is down, front is -Y. Author in the character's unit scalp ellipsoid.
import bpy,math,sys,random,json
from math import sin,cos,pi
from mathutils import Vector
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
web=Path(sys.argv[-1])
names=['Velvet roll','Ribbon shards','Swirl wave','Comet tails','Paper crop','Rococo','Swoop','Cloud bun','Apple bob','Braided cloud','Chisel bob','Long drape','Petal fringe','Star flip','Bell bob','Candy rolls','Twin scroll','Marshmallow','Heart puff','Flame bob','Twin knots','Mini flip','Bun curls','Buzz','Crop','Mohawk','Nova spikes','Coils','Locs','Side part','Quiff','Bowl','Curtains','Choppy','Side fringe','Afro','Soft waves','Wolf cut','Layered flip','Straight','Ringlets','Side pony','Top knot','Long straight','Butterfly','Side braid','Shag']
verts=[];faces=[]
def put(p):verts.append((p[0],-p[2],p[1]));return len(verts)-1
def link(a,b):
 for i in range(len(a)):faces.append((a[i-1],a[i],b[i],b[i-1]))
def ball(x,y,z,w,h,d,n=12):
 last=None
 for j in range(9):
  t=.005+(pi-.01)*j/8
  ring=[put((x+w*sin(t)*cos(i*2*pi/n),y+h*cos(t),z+d*sin(t)*sin(i*2*pi/n))) for i in range(n)]
  if last:link(last,ring)
  else:faces.append(tuple(reversed(ring)))
  last=ring
 faces.append(tuple(last))
def strand(P,width,flat=.69,end=.025,sharp=False):
 # Catmull-Rom centreline with parallel transported cross sections.
 pts=list(map(Vector,P));line=[]
 for i in range(len(P)-1):
  a,b,c,d=pts[max(i-1,0)],pts[i],pts[i+1],pts[min(i+2,len(P)-1)]
  for j in range(1 if sharp else 4):
   t=j/4;line.append(b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a))))
 line.append(pts[-1]);side=Vector((0,0,1));prev=None
 for i,p in enumerate(line):
  f=i/(len(line)-1);v=(line[min(i+1,len(line)-1)]-line[max(i-1,0)]).normalized()
  u=v.cross(side)
  if u.length<.001:u=v.orthogonal()
  u.normalize();side=u.cross(v).normalized()
  r=width*((.75+.25*sin(f*pi))*(1-f**3)+end*f**3)
  n=5 if sharp else 10
  ring=[put(p+r*(cos(j*2*pi/n)*u+flat*sin(j*2*pi/n)*side)) for j in range(n)]
  if prev:link(prev,ring)
  else:faces.append(tuple(reversed(ring)))
  prev=ring
 faces.append(tuple(prev))
def swirl(x,y,z,r,s=1):
 strand([(x+s*r*(1-j/18)*cos(.5*j),y+r*(1-j/18)*sin(.5*j),z+.012*j) for j in range(16)],r*.52,.88)
def braid(s):
 for k in range(3):
  strand([(s*(1.06+.105*cos(j*pi/4+k*2*pi/3)),.14-j*.067,.08+.105*sin(j*pi/4+k*2*pi/3)) for j in range(23)],.093,1,.5)
 ball(1.06*s,-1.34,.08,.15,.12,.15)
 strand([(1.06*s,-1.36,.08),(s*1.1,-1.58,.1),(s*1.24,-1.7,.1)],.15)
for i,name in enumerate(names):
 verts.clear();faces.clear();random.seed(i)
 cap=.04 if i in (23,25,30,42) else .103
 for j in range(13):
  ring=[]
  for k in range(40):
   a=k*pi/20;ang=.01+j/12*(1.69-.71*cos(a)+.025*sin(a*5+i))
   r=1+cap+.025*sin(6*a)*sin(ang)
   ring.append(put([r*sin(ang)*sin(a),r*cos(ang),r*sin(ang)*cos(a)]))
  if j:link(prev,ring)
  else:faces.append(tuple(reversed(ring)))
  prev=ring
 link(prev,[put([.86*verts[p][0],.86*verts[p][2],-.86*verts[p][1]]) for p in prev])
 if i in (23,24,25,26,27,28,35):
  if i in (23,24,27,35):
   for j in range(4 if i!=35 else 6):
    for k in range(15):
     a=(k+.5*(j%2))*pi*2/15;t=.12+j*(.17 if i==35 else .29)
     x,y,z=sin(t)*sin(a),cos(t),sin(t)*cos(a)
     r={23:.064,24:.14,27:.213,35:.32}[i]*random.uniform(.8,1.15)
     if i==24:strand([(x,y,z),(1.06*x+.1,y+.16,z*1.05),(x*1.21+.29,y+.2,z*1.16)],r)
     else:ball(x,y,z,r,r,r,8)
  elif i==25:
   for k in range(15):
    a=-2.25+k*.24;strand([(0,cos(a),sin(a)),(.02,1.28*cos(a),1.21*sin(a)),((-1)**k*.28,1.71*cos(a+.18),1.39*sin(a+.18))],.22)
  elif i==26:
   for k in range(11):
    a=-2.15+k*.44;strand([(.68*sin(a),.82*cos(a),.02),(1.15*sin(a),1.15*cos(a),.03),(1.72*sin(a+.21),1.86*cos(a+.21),-.06)],.4)
   for s in (-1,1):strand([(0,1,.45),(.38*s,.71,.78),(.56*s,.15,.95)],.27)
  else:
   for k in range(21):
    a=k*pi*2/21;r=1.11+random.random()*.09
    strand([(0,1,0),(.69*sin(a),1,.69*cos(a)),(r*sin(a),.63,r*cos(a)),(r*sin(a),-.38+.78*cos(a)+random.random()*.23,r*cos(a))],.126,.92,.81)
 else:
  sharp=i in (1,4,10,13,19)
  long={11:1.95,39:1.64,43:2.27,40:1.84,44:1.7,36:1.1,37:1.26,38:1.22}.get(i,.87 if i<23 else .57)
  if i not in (5,6,17,29,30,31,32,33,34,41,42,45):
   for k in range(13):
    a=1.29+k*.31;u,v=sin(a),cos(a)
    flip=.32 if i in (4,6,13,14,19,21,37,38,44,46) else -.14
    path=[(.63*u,.72,.65*v),(u,.16,v)]
    for j in range(1,6):
     w=1+.08*j/5+flip*(j/5)**4
     if i in (36,40):w+=.13*sin(j*2+k*.5)
     path.append((u*w,.16-(long+.16+sin(k*5)*.11)*j/5,v*w))
    strand(path,.26,.88,.69 if i in (10,12,39) else .04,sharp)
  if i in (5,7,8,9,12,18):
   for k in range(11):
    a=(k-5)*.44;r=.34+.12*cos(k*3)
    ball(1.03*sin(a),.93*cos(a),-.16,r,r,r)
  if i in (1,3,4,6,10,17,19,29,30,31,33,34,37,38,46):
   count={1:3,3:2,4:2,6:1,10:3,17:4,19:4,31:7,30:6}.get(i,8)
   for k in range(count):
    x=(2*(k+.5)/count-1)*.94
    h=(.58 if i in (29,30,31,33,37,38,46) else .46)+(.0 if i in (31,10) else .115*sin(k*7+i))
    if i==34:h=.15+.36*x
    shift=.46 if i in (1,3,6,29,30,34) else .13*sin(i+k)
    if i==19:h=1.47+.18*cos(k*4)
    strand([(.4*x+shift,.94,.21),(.68*x+shift*.5,1.03,.58),(x,.79,.79*math.sqrt(1-.68*x*x)),(x-shift,h,.97*math.sqrt(1-.68*x*x))],min(.36,1.36/count+.035),.69,.76 if i in (10,31) else .035,sharp)
  else:
   for s in [-1,1]:
    for j in range(3 if i>=29 else 1):
     f=.13*j;part=.22 if i in (0,2,5,7,15,16,41,45) else 0
     strand([(part,.91,.39),(.39*s, .91+f,.68-f),(.78*s,.62+f,.67-f),((1.19 if i in (13,14,21,38,44,46) else .99)*s,(.38 if i<23 else .05)+f,.4-f)],(.32 if i<23 else .185),.82)
  if i in (0,2,5,7,9,12,14,15,16,17,20,21,22):
   swirl(-.36 if i in (2,7,15,20) else 0,.82 if i in (2,7,15,20) else 1.19,.73 if i in (2,7,15,20) else .21,.48 if i in (2,7,15,20) else .25)
  if i in (0,5,15,16,22):
   for s in [-1,1]:swirl(s,-.54,.22,.32,s)
  if i==5:
   for j in range(3):swirl(.68+j*.2,1.05-j*.54,.39,.38,-1)
  if i in (7,22,42):ball(.64 if i!=42 else 0,1.04,-.43,.51,.51,.51)
  if i in (9,45):braid(1)
  if i==20:
   for s in [-1,1]:ball(s,-.94,0,.27,.32,.29)
  if i==1:
   for s in (-1,1):
    strand([(s*.18,.81,.12),(s*.46,1.39,.22),(s*1.19,1.02,.31)],.34,.78,.65,True)
  if i==4:
   strand([(0,.94,0),(-.19,1.44,.01),(.28,1.27,.06)],.21,1,.55,True)
  if i==2:
   strand([(.48,.88,.35),(1.04,.6,.26),(1.16,-.16,.33),(.83,-.92,.62)],.29)
  if i==6:
   strand([(.35,.8,.44),(-.38,.93,.47),(-.87,.66,.38),(-.68,1.38,.1)],.32)
  if i==13:
   for side in [-1,1]:
    for k in range(3):
     strand([(side*.7,.3-k*.31,.0),(side*1.01,.35-k*.32,.11),(side*1.48,.65-k*.49,.04)],.31,.9,.02,True)
  if i==14:
   for s in (-1,1):
    strand([(s*.87,.25,.07),(s*1.12,-.41,.08),(s*1.58,-.33,.07)],.38)
  if i==16:
   for s in (-1,1):swirl(s*.81,.38,.59,.59,s)
  if i==18:
   for s in (-1,1):
    swirl(s*.73,.39,.69,.255,s)
    strand([(0,1,.2),(s*.25,1.47,.13),(s*.46,1.26,.11),(0,.95,.21)],.096)
  if i==20:
   for s in (-1,1):ball(s,.03,.02,.33,.83,.39)
  if i==21:
   for s in (-1,1):strand([(s*.74,.47,.36),(s*.99,.13,.38),(s*1.34,.02,.31)],.25)
  if i==30:
   for k in range(4):
    y=.84+k*.095
    strand([(-.89,.45,.44),(-.5,y,.65-k*.14),(.4,y+.12,.55-k*.14),(.99,.43,.06)],.14)
  if i in (36,40,44):
   for s in (-1,1):
    strand([(0,.96,.25),(s*.73,.93,.52),(s*1.04,.25,.46),(s*.92,-.46,.44),(s*1.22,-1.05,.31),(s*.82,-1.54,.33)],.19)
  if i in (41,45):
   strand([(.2,.94,.55),(-.59,.68,.69),(-.73,.31,.68),(-.61,-.23,.73)],.17)
  if i in (3,6,41,42):
   for k in range(5):
    x=0 if i==42 else 1
    strand([(.64*x,.8 if not x else .16,-.57),(1.25*x+.09*k,1.35 if not x else .5,-.86),(1.18*x+.071*k,1.24 if not x else (-1.38+.13*k if i==41 else -.75+.22*k),-.82+.10*k)],.21)
  if i in (8,11,18,46):
   for s in [-1,1] if i==18 else [1]:strand([(0,1,.1),(s*.21,1.36,.12),(s*.36,1.24,.15),(0 if i==18 else .48,1.04,.18)],.077)
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
 obj=bpy.data.objects.new('Cut%02d'%i,mesh);bpy.context.collection.objects.link(obj)
 bpy.context.view_layer.objects.active=obj
 import bmesh
 bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]);bm.to_mesh(mesh);bm.free()
 if i in (8,12,17,20):
  mod=obj.modifiers.new('Polish','SUBSURF');mod.levels=1;bpy.ops.object.modifier_apply(modifier=mod.name)
 for p in obj.data.polygons:p.use_smooth=True
bpy.ops.export_scene.gltf(filepath=str(web.resolve()/'hair.glb'),export_format='GLB',export_animations=False,export_texcoords=False,export_materials='NONE')
(web/'cuts.js').write_text('export const cuts='+json.dumps(names)+';\n')
