// Map by role without renaming source nodes (animation tracks use those names).
import {Quaternion,Vector3} from 'three';
import {initRig} from './studio.js';
export const roles=['Root','Hips','Spine','Chest','UpperChest','Neck','Head',
 ...['L','R'].flatMap(s=>['Shoulder','UpperArm','Forearm','Hand','Thigh','Shin','Foot','Toes'].map(k=>k+s))];
const center={root:'Root',hips:'Hips',hip:'Hips',pelvis:'Hips',spine:'Spine',abdomen:'Spine',spine01:'Spine',spine001:'Chest',spine002:'UpperChest',spine1:'Chest',spine02:'Chest',spine2:'UpperChest',spine03:'UpperChest',chest:'Chest',torso:'Chest',upperchest:'UpperChest',neck:'Neck',neck01:'Neck',head:'Head',torsojoint1:'Hips',torsojoint2:'Spine',torsojoint3:'Chest',neckjoint1:'Neck',neckjoint2:'Head'};
const limb={clavicle:'Shoulder',collar:'Shoulder',shoulder:'Shoulder',upperarm:'UpperArm',arm:'UpperArm',lowerarm:'Forearm',forearm:'Forearm',elbow:'Forearm',wrist:'Hand',hand:'Hand',palm2:'Hand',hip:'Thigh',thigh:'Thigh',upleg:'Thigh',upperleg:'Thigh',leg:'Shin',lowerleg:'Shin',knee:'Shin',calf:'Shin',shin:'Shin',foot:'Foot',ankle:'Foot',toe:'Toes',toes:'Toes',toebase:'Toes'};
const clean=n=>n.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^(mixamorig\d*|skeleton|bip0*1|def|jbip)/,'');
function identify(n,legacy){
 const k=clean(n);
 if(Object.hasOwn(center,k))return center[k];
 const indexed=k.match(/^(leg|arm)joint([lr])(\d?)$/);
 if(indexed){
  const [,part,s,num]=indexed;
  const r=part==='leg'?({1:'Thigh',2:'Shin',3:'Foot',5:'Toes'})[num]:
   (s==='l'&&legacy.cesium?{4:'UpperArm',3:'Forearm',2:'Hand'}:{1:'UpperArm',2:'Forearm',3:'Hand'})[num||1];
  return r&&r+s.toUpperCase();
 }
 for(const side of ['left','right','l','r']){
  const s=side[0].toUpperCase();
  for(const body of [k.startsWith(side)&&k.slice(side.length),k.endsWith(side)&&k.slice(0,-side.length)]){
   if(!body)continue;
   if(body==='shoulder'&&legacy.direct)return 'UpperArm'+s;
   if(Object.hasOwn(limb,body))return limb[body]+s;
   const finger=body.match(/^(?:hand)?(thumb|index|middle|ring|little|pinky)([123]?)$/);
   if(finger)return (finger[1]==='pinky'?'Little':finger[1][0].toUpperCase()+finger[1].slice(1))+(finger[2]||1)+s;
  }
 }
}
export function detect(names){
 const keys=names.map(clean), map={};
 const legacy={direct:keys.includes('elbowl')&&!keys.some(n=>/upperarm|^leftarm/.test(n)),cesium:keys.includes('armjointl4')};
 for(const name of names){
  const role=identify(name,legacy);
  if(role&&!map[role])map[role]=name;
 }
 if(names.includes('Body')&&names.includes('PoleTargetL')&&names.includes('Palm2R')){
  map.Root='Body';delete map.Hips;
 }
 if(!map.Root&&map.Hips){map.Root=map.Hips;delete map.Hips}
 return map;
}
const position=b=>b.getWorldPosition(new Vector3());
export function connectRig(c,custom){
 const source=c.joints,names=Object.keys(source);
 const map=detect(names);
 if(custom)for(const role of roles)map[role]=custom[role];
 c.sourceJoints=source;c.mapping=map;
 const used=new Set(), j=Object.create(null);
 for(const [role,n] of Object.entries(map)){
  if(!n||!Object.hasOwn(source,n)||used.has(n))continue;
  j[role]=source[n];used.add(n);
 }
 if(!j.Root||!roles.slice(1).some(k=>j[k]))return false;
 for(const n of names)if(!used.has(n)){
  let key='Extra_'+n;
  while(j[key])key+='_';
  j[key]=source[n];
 }
 // Preserve old Poseme lookups for tubes, stretch, rig editing and saved scenes.
 for(const n of names)if(/^[a-z]/.test(n)&&!j[n])Object.defineProperty(j,n,{value:source[n]});
 // Robot Expressive exports its feet as independent targets. Link them
 // to the shins on the edit clone and restore native parents for its clips.
 // Detached IK feet on imported Robot Expressive rigs remain siblings
 // of the torso. Cache their leg-space offsets without changing parents.
 if(c.originalRig&&source.PoleTargetL&&source.Palm2R&&source.Body){
  c.footTargets=[];
  for(const side of ['L','R']){
   const shin=j['Shin'+side],foot=j['Foot'+side];
   if(shin&&foot&&shin===source['LowerLeg'+side]&&foot===source['Foot'+side]&&foot.parent!==shin){
    const local=shin.worldToLocal(position(foot));
    c.footTargets.push({shin,foot,local});
   }
  }
 }
 if(!c.originalRig&&source.PoleTargetL&&source.Palm2R&&source.Body){
  const links=[];
  for(const s of ['L','R']){
   const leg=j['Shin'+s],foot=j['Foot'+s],hand=j['Hand'+s];
   if(!leg||!foot||!hand||leg!==source['LowerLeg'+s]||foot!==source['Foot'+s]||hand!==source['Palm2'+s])continue;
   for(const [child,parent] of [[foot,leg],...['Palm1','Palm3','Thumb'].map(n=>[source[n+s],hand])]){
    if(!child||child.parent===parent)continue;
    links.push({child,parent,original:child.parent});
    parent.attach(child);
   }
  }
  c.nativeParents=enabled=>{for(const {child,parent,original} of links)(enabled?original:parent).attach(child)};
 }
 // Normalize backward or sideways imports once, before recording rest
 // frames. Subsequent actions leave the artist's scene heading untouched.
 if(!c.rig&&j.UpperArmL&&j.UpperArmR){
  const across=position(j.UpperArmL).sub(position(j.UpperArmR));
  const yaw=Math.atan2(across.z,across.x);
  if(Math.hypot(across.x,across.z)>.001 && Math.abs(yaw)>Math.PI/4){
   const root=c.group.children[0];
   root.rotateOnWorldAxis(new Vector3(0,1,0),yaw);
   root.position.applyAxisAngle(new Vector3(0,1,0),yaw);
  }
 }
 c.joints=j;c.studio=true;c.retarget=true;
 c.canGrip=Object.keys(j).some(k=>/^(Thumb|Index|Middle|Ring|Little)\d[LR]$/.test(k));
 c.group.updateMatrixWorld(true);
 for(const [k,b] of Object.entries(j)){
  const u=b.userData;
  u.role=k;u.restScale=b.scale.clone();u.rest=b.quaternion.clone().normalize();
 }
 initRig(c);
 // Calibrate each chain against a virtual T-pose. Keep the authored bind
 // matrices on the skin and leave the visible starting pose untouched.
 const corrections=new Map(), axes=new Map();
 for(const s of ['L','R']){
  for(const [a,b,v] of [['UpperArm','Forearm',[s==='L'?1:-1,0,0]],['Forearm','Hand',[s==='L'?1:-1,0,0]],['Thigh','Shin',[0,-1,0]],['Shin','Foot',[0,-1,0]]]){
   const base=j[a+s],end=j[b+s];if(!base||!end)continue;
   const dir=position(end).sub(position(base));
   if(dir.lengthSq()<1e-10)continue;
   dir.normalize();
   axes.set(base,dir.clone().applyQuaternion(base.getWorldQuaternion(new Quaternion()).invert()));
   corrections.set(base,new Quaternion().setFromUnitVectors(dir,new Vector3(...v)));
  }
 }
 function correction(b){
  for(let p=b;p;p=p.parent)if(corrections.has(p))return corrections.get(p);
  return new Quaternion();
 }
 for(const b of Object.values(j)){
  const u=b.userData,world=b.getWorldQuaternion(new Quaternion());
  if(axes.has(b))u.axis=axes.get(b);
  u.frame.premultiply(correction(b.parent)).normalize();
  u.rest=u.frame.clone().invert().multiply(correction(b)).multiply(world).normalize();
 }
 c.sole=Math.min(...[j.FootL,j.FootR].filter(Boolean).map(b=>position(b).y));
 return true;
}
