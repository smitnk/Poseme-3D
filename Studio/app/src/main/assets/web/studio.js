import {supports,setLook,validLook,flipLook} from './face-surface.js';
export {supports,setLook,validLook};
import {bindFace,actorExpression,blendFace,updated} from './actor-faces.js';
export {updated};
import {adaptSix,initSix,morph,setFace,mirrorFace} from './six.js';
export {morph};
import { supportHeight } from './grounding.js';
import { facePack } from './face-pack.js';
import { applyEyes, mirrorEyes, eyeExpression } from './biscuit-eyes.js';
import { catalog, motionAttribution } from './catalog.js';
import { adaptPose, adaptGrip, hasFace } from './adapters.js';
// Pose channels are expressed in character space, in degrees. Keep the artist's
// bind transforms, hierarchy and skin weights, even on the mechanical rig.
import { Quaternion, Euler, Vector3, MathUtils } from 'three';
export const cast = {
  aria: ['Aria','models/01-Aria.glb'], iris: ['Iris','models/02-Iris.glb'], puff: ['Puff','models/03-Puff.glb'],
  mallow: ['Mallow-Mittens', 'models/Mallow-Mittens.glb'],
  pico: ['Pico', 'models/Pico.glb'],
  mochi: ['Mochi', 'models/Mochi-Fingers.glb'],
  biscuit: ['Biscuit', 'models/Biscuit.glb'],
  mallowFemale: ['Mallow-Mittens Female', 'models/Mallow-Mittens-Female.glb'],
  mochiFemale: ['Mochi Female', 'models/Mochi-Female.glb'],
  pip: ['Pip','models/01-Pip.glb'],
  pear: ['Pear','models/02-Pear.glb'],
  reed: ['Reed','models/03-Reed.glb'],
  pebble: ['Pebble','models/04-Pebble.glb'],
  loop: ['Loop','models/05-Loop.glb'],
  bento: ['Bento','models/06-Bento.glb'],

};
const finger = /^(Index|Middle|Ring|Little|Thumb)(\d)([LR])$/;
export function region(n) {
  if (finger.test(n)) return n.endsWith('L') ? 'Left hand' : 'Right hand';
  if (/^(Jaw|Eye|Brow|Mouth|Tongue|Corner)/.test(n)) return 'Face';
  if (/^(Receiver|Panel|Piston|Roller)/.test(n)) return 'Mechanics';
  if (/^(Toes|Shoulder|Chest|UpperChest|Root|Neck)/.test(n)) return 'Detail';
  return 'Body';
}
export function initRig(c) {
  for (const b of Object.values(c.joints)) {
    b.userData.frame = b.parent.getWorldQuaternion(new Quaternion());
    b.userData.origin = b.position.clone();
  }
  const root = c.joints.Root;
  // Convert the studio's vertical travel to the local units of the armature.
  c.up = new Vector3(0, 1, 0).applyQuaternion(root.userData.frame.clone().invert())
    .divide(root.parent.getWorldScale(new Vector3()));
  c.offset = 0;
  initSix(c);bindFace(c);
}
export function positionState(c){
  if(!c.studio)return;
  const positions={};
  for(const [k,b] of Object.entries(c.joints)){
    const value=b.position.clone();
    if(k==='Root')value.addScaledVector(c.up,-c.offset);
    if(value.distanceToSquared(b.userData.origin)>1e-16)positions[k]=value.toArray();
  }
  return Object.keys(positions).length?positions:undefined;
}
export function placeBones(c,a,b=a,f=0){
  const tmp=new Vector3();
  for(const [k,j] of Object.entries(c.joints)){
    const pos=j.position,base=j.userData.origin;
    if(a?.[k])pos.fromArray(a[k]);else pos.copy(base);
    pos.lerp(b?.[k]?tmp.fromArray(b[k]):base,f);
  }
  c.rootBase=c.joints.Root.position.clone();
}
export function validPositions(p){
  return p===undefined || (p && typeof p==='object' && !Array.isArray(p) &&
    Object.values(p).every(v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<10000)));
}
export function lift(c, y) {
  c.offset = y;
  const b = c.joints.Root;
  b.position.copy(c.rootBase||b.userData.origin).addScaledVector(c.up, y);
  if(c.rig)b.userData.base.copy(b.position);
}
function write(b, q) {
  const { frame, rest } = b.userData;
  b.quaternion.copy(frame).invert().multiply(q).multiply(frame).multiply(rest).normalize();
}
function read(b) {
  const { frame, rest } = b.userData;
  return frame.clone().multiply(b.quaternion).multiply(rest.clone().invert()).multiply(frame.clone().invert()).normalize();
}
const rotation = (x=0,y=0,z=0) => new Quaternion().setFromEuler(new Euler(...[x,y,z].map(MathUtils.degToRad)));
export function mirrorRig(c) {
  flipLook(c);
  if(c.faceMesh)mirrorFace(c);
  if(c.eyes) mirrorEyes(c);
  const snapshot = Object.entries(c.joints).map(([name, b]) => [name, read(b), b.userData.stretch, b.userData.lid]);
  for (const [name, q, stretch, lid] of snapshot) {
    const twin = c.joints[name.replace(/[LR]$/, s => s === 'L' ? 'R' : 'L')];
    if(!twin)continue;
    q.y *= -1; q.z *= -1;
    write(twin, q);
    twin.userData.stretch = stretch; twin.userData.lid = lid;
  }
}

export const grips = ['Open','Soft','Fist','Point','Peace','Thumbs up','Pinch'];
export function grip(c, style, side = 'Both') {
  if (adaptGrip(c,style,side,write)) return;
  for (const [name, b] of Object.entries(c.joints)) {
    const m = name.match(finger);
    if (!m || (side !== 'Both' && side[0] !== m[3])) continue;
    const [,digit,segment,hand] = m, s = hand === 'L' ? 1 : -1;
    const thumb = digit === 'Thumb', index = digit === 'Index', middle = digit === 'Middle';
    const amount = {Open:0, Soft:0.28, Fist:1, Point:index ? 0 : 1,
      Peace:index || middle ? 0 : 1, 'Thumbs up':thumb ? -0.55 : 1, Pinch:index || thumb ? 0.67 : 0.15}[style];
    const flex = (c.type === 'pico' ? [46,36] : [56,65,38])[segment-1];
    const fan = style === 'Peace' && segment === '1' ? (index ? -14 : middle ? 12 : 0) : 0;
    if(c.six){
      const plane=rotation(s*c.six.roll);
      const curl=rotation(0,s*(thumb?26*amount:fan),-s*amount*flex*(thumb ? .46 : .92));
      write(b,plane.clone().multiply(curl).multiply(plane.invert()));continue;
    }
    write(b, rotation(0, s * (thumb ? 19 * amount : fan), -s * amount * flex * (thumb ? 0.47 : 1)));
  }
}
// Left/right eye opening, brow angle, jaw, gaze, mouth tilt and eye slant.
const faces = {
  Neutral:[1,1,0,0,0,0,0],
  Happy:[.76,.76,13,6,0,0,11],
  Curious:[1.18,.77,19,3,9,-12,8],
  Focus:[.65,.65,16,-3,0,0,16],
  Surprised:[1.38,1.38,-16,12,0,0,0],
  Sleepy:[.32,.32,-10,2,-4,5,-5],
  Blink:[.09,.09,0,0,0,0,0],
  'Wink L':[.10,1,12,4,0,-8,10],
  'Wink R':[1,.10,12,4,0,8,10],
  Laugh:[.24,.24,17,11,0,0,16],
  Angry:[.52,.52,29,-5,0,0,26],
  Worried:[1.06,1.06,-24,4,0,-6,-17],
  Suspicious:[.56,.92,24,-3,-10,9,13],
  Sad:[.73,.73,-30,-4,0,0,-23],
  Dizzy:[1.22,.45,-9,8,7,-16,30],
  Proud:[.87,.87,9,-3,5,7,6],
};
export const expressions = [...Object.keys(faces),...Object.keys(facePack)];
// The face bank never drives head, body or hands. Use only the native rig's
// degrees of freedom; no extra meshes, textures or expression-specific shaders.
function presetFace(c,p) {
  for (const [key,b] of Object.entries(c.joints)) {
    if (region(key)!=='Face') continue;
    const i=key.endsWith('L')?0:1, s=i===0?1:-1;
    if(key.startsWith('Eye')) {
      b.userData.lid=p.lids[i];
      // Pico's display must stay flat. Tilt its two indicators in unison
      // for a glance instead of twisting them back through the screen.
      write(b,c.type==='pico'
        ? rotation(0,0,s*p.slant[i]+p.gaze)
        : rotation(p.pitch,p.gaze,s*p.slant[i]));
    } else if(key.startsWith('Brow')) write(b,rotation(0,0,s*p.brows[i]));
    else if(key.startsWith('Corner')) write(b,rotation(0,0,s*25*p.smile+p.tilt));
    else if(key==='Mouth') write(b,rotation(0,0,(p.smile>.2?180:0)+p.tilt));
    else write(b,rotation(key==='Jaw' ? p.jaw : -p.jaw*.55,0,p.tilt*.32));
  }
  syncScale(c);
}
export function expression(c,name) {
  if(c.actorFace)return actorExpression(c,name,Object.hasOwn(facePack,name)?facePack[name]:null);
  if(c.six)return setFace(c,name);
  if (c.eyes) return eyeExpression(c,name);
  if (!hasFace(c)) return;
  if (Object.hasOwn(facePack,name)) {
    presetFace(c,facePack[name]);
    c.expr=name;
    return;
  }
  const [left,right,brow,jaw,gaze,tilt,slant] = faces[name];
  for (const [key,b] of Object.entries(c.joints)) {
    if (region(key)!=='Face') continue;
    const s = key.endsWith('L') ? 1 : -1;
    if (key.startsWith('Eye')) {
      // All three rigs use the local Z axis for the height of the eye.
      b.userData.lid = s===1 ? left : right;
      write(b,rotation(0,c.type==='pico'?0:gaze,s*slant));
    } else if (key.startsWith('Brow') || key.startsWith('Corner')) {
      write(b,rotation(0,0,s*brow+tilt));
    } else if (key==='Mouth') {
      // Pico's curved display stroke can be turned over for a smile.
      write(b,rotation(0,0,tilt+(['Happy','Laugh','Proud','Wink L','Wink R'].includes(name)?180:0)));
    } else write(b,rotation(key==='Jaw' ? jaw : -jaw*.55,0,tilt*.32));
  }
  c.expr=name;
  syncScale(c);
}
export function syncScale(c) {
  if(c.rig){ c.refreshStretch();return; }
  for (const b of Object.values(c.joints)) {
    const {stretch:k,restScale,lid=1}=b.userData;
    const w=1/Math.sqrt(k);
    b.scale.set(restScale.x*w,restScale.y*k,restScale.z*w*lid);
  }
}
// Upper arms extend along +/-X in the bind pose. A positive X rotation
// pitches the torso forward. The robot's forearm is a child of the piston.
const idle = {UpperArmL:[0,0,-69], UpperArmR:[0,0,69], ForearmL:[0,-17], ForearmR:[0,17]};
const down = { ...idle, Spine:[14], ThighL:[-40], ShinL:[75], FootL:[-35], ThighR:[-40], ShinR:[75], FootR:[-35] };
const wave = {...idle, Head:[0,-9,7], UpperArmR:[0,0,-13], ForearmR:[0,0,-65], HandR:[0,0,-16]};
const cheer = {UpperArmL:[0,0,41], UpperArmR:[0,0,-41], Head:[-12], ForearmL:[0,0,12], ForearmR:[0,0,-12]};
const reach = {...idle, UpperArmL:[0,-60,-5], ForearmL:[0,-20], Head:[0,24,-6]};
const present = {...idle,UpperArmL:[0,-16,-35],ForearmL:[0,-18,62],HandL:[75,0,9],Head:[1,25,6]};
const stretch = { ...idle,UpperArmL:[0,0,35],UpperArmR:[0,0,-35],Head:[-16],Spine:[-8],Body:[-5]};
const sway = {...idle,Spine:[0,0,15],Body:[0,0,6],Head:[0,5,10],UpperArmL:[0,0,-12],UpperArmR:[0,0,45]};
const startle = {...idle,Spine:[-10],Body:[-6],Head:[-15],UpperArmL:[0,0,-29],UpperArmR:[0,0,29],ForearmL:[0,-46,64],ForearmR:[0,46,-64]};
const listen = {...idle,Head:[7,-25,14],Neck:[0,0,6],ForearmR:[0,20,-42],ReceiverR:[72]};
const common = {
  Idle:idle, Wave:wave, Cheer:cheer, Reach:reach,
  Bow:{...idle,Spine:[28],Chest:[12],Head:[9],Body:[15]},
  Curious:{...idle,Head:[4,22,-17],ForearmR:[0,60,-18], BrowL:[0,0,23]},
  Shrug:{UpperArmL:[0,0,-32],UpperArmR:[0,0,32],ForearmL:[0,-20,86],ForearmR:[0,20,-86],Head:[-5,0,9]},
  Hug:{UpperArmL:[0,-53,-14],UpperArmR:[0,53,14],ForearmL:[0,-36],ForearmR:[0,36],Head:[-5]},
  Star:{UpperArmL:[0,0,22],UpperArmR:[0,0,-22],ThighL:[0,0,24],ThighR:[0,0,-24],Head:[0,0,9]},
  Present:present, 'Open palms':{...present,UpperArmR:[0,16,35],ForearmR:[0,18,-62],HandR:[-75,0,-9],Head:[-4]},
  Stretch:stretch, Sway:sway, Startled:startle, Listen:listen,
  'High five':{...idle,UpperArmL:[0,-24,10],ForearmL:[0,-12,46],HandL:[78,0,10],Head:[-6,18]},
  'Look up':{...idle,Head:[-23],Neck:[-6],ForearmR:[0,29]},
  'Look down':{...idle,Head:[17],Neck:[7],Spine:[9],Body:[4]},
  'Hands out':{...idle,UpperArmL:[0,-66,-20],UpperArmR:[0,66,20],ForearmL:[0,-16,22],ForearmR:[0,16,-22]},
  'Side reach':{...idle,Head:[0,31],UpperArmL:[0,-14,7],HandL:[55]},
  'Stage left':{...present,Head:[0,-17,5],Chest:[0,18],Body:[0,20],UpperArmL:[0,0,9]},
  'A-pose':{UpperArmL:[0,0,-45],UpperArmR:[0,0,45]}, 'T-pose':{},
};
const stride = {...idle,UpperArmL:[27,0,-72],UpperArmR:[-27,0,72],ThighL:[-28],ShinL:[12],FootL:[16],ThighR:[21],ShinR:[14],FootR:[-22],Chest:[0,9]};
const run = {...stride,Spine:[13],UpperArmL:[42,0,-68],UpperArmR:[-44,0,68],ForearmL:[0,-62],ForearmR:[0,74],ThighL:[-63],ShinL:[64],ThighR:[35],ShinR:[63],FootL:[-1],FootR:[-16],lift:0.08};
const jump = {...cheer,ThighL:[-32],ShinL:[74],ThighR:[-10],ShinR:[38],lift:0.29};
const kick = {...idle,UpperArmL:[0,0,-20],UpperArmR:[0,0,24],Spine:[-12],ThighL:[-87],FootL:[-14]};
const lunge = {...idle,ThighL:[-62],ShinL:[65],FootL:[-3],ThighR:[31],ShinR:[10],FootR:[-24],Spine:[15],UpperArmL:[30,0,-68],UpperArmR:[-42,0,60]};
const march = {...idle,ThighL:[-74],ShinL:[82],FootL:[-8],UpperArmL:[27,0,-70],UpperArmR:[-49,0,68],ForearmR:[0,52]};
const dance = {...sway,ThighL:[-32,0,19],ShinL:[51],UpperArmR:[0,0,-27],ForearmL:[0,-22,50],Spine:[0,0,-10],Head:[0,16,14]};
const human = {
  Lunge:lunge, March:march, Groove:dance,
  'Side bend':{...sway,UpperArmR:[0,0,-53],ForearmR:[0,0,-17],Spine:[0,0,21]},
  'Ready':{...down,ThighL:[-27,0,18],ThighR:[-27,0,-18],ShinL:[48],ShinR:[48],FootL:[-21],FootR:[-21],ForearmL:[0,-51],ForearmR:[0,51]},
  'Air split':{...cheer,ThighL:[-32,0,37],ThighR:[21,0,-42],lift:.25},
  'Tiptoe':{...stretch,FootL:[22],FootR:[22],ToesL:[-22],ToesR:[-22],lift:.05},
  'Skate':{...idle,Spine:[26],Head:[-18],ThighL:[42,0,15],ShinL:[14],UpperArmR:[-30,0,12],UpperArmL:[35,0,-14]},
  Stride:stride, Run:run, Jump:jump, Kick:kick, Crouch:down,
  Sit:{...idle,ThighL:[-90],ThighR:[-90],ShinL:[90],ShinR:[90],UpperArmL:[-38,0,-70],UpperArmR:[-38,0,70]},
  Think:{...idle,UpperArmR:[-44,0,61],ForearmR:[0,122,-15],Head:[10,-13,-8]},
  Sad:{...idle, Spine:[12],Neck:[13],Head:[13],UpperArmL:[0,0,-76],UpperArmR:[0,0,76]},
  Balance:{...idle, UpperArmL:[0,0,3],UpperArmR:[0,0,-3],ThighR:[-52,0,-18],ShinR:[100],Spine:[0,0,-8]},
};
const robot = {
  Tune:{...idle,Head:[2,-14,7],ReceiverL:[79],ReceiverR:[-43],BrowL:[0,0,21]},
  'Power save':{...idle,Head:[11],Neck:[4],Body:[4],ForearmL:[0,-36],ForearmR:[0,36],BrowL:[0,0,-22],BrowR:[0,0,22]},
  'Port open':{...idle,Panel:[-64],UpperArmL:[0,0,-30],UpperArmR:[0,0,30],Head:[7]},
  'Bank left':{...idle,Body:[4,18,8],Head:[0,16,-3],UpperArmR:[0,0,8],Roller:[-6]},
  'Lift off':{...idle,Body:[-4],Head:[-10],UpperArmL:[0,0,-26],UpperArmR:[0,0,26],lift:.18},
  'Calibrate':{...idle,UpperArmL:[0,-22,-9],UpperArmR:[0,22,9],PistonL:[28],PistonR:[-28],HandL:[38],HandR:[-38]},
  'Beacon':{...idle,ForearmL:[0,-16,26],UpperArmL:[0,-10,13],ReceiverL:[-75],ReceiverR:[75],BrowR:[0,0,18]},
  Signal:{...wave,ReceiverL:[35],ReceiverR:[-35],BrowL:[0,0,14],BrowR:[0,0,-14]},
  Scan:{...idle,Head:[-6,36],ReceiverL:[54],ReceiverR:[54],BrowL:[0,0,-14]},
  Service:{...idle,UpperArmL:[0,0,-38],UpperArmR:[0,0,38],Panel:[-42],Head:[14]},
  Standby:{...idle,Head:[16],Body:[6],BrowL:[0,0,-12],BrowR:[0,0,12]},
  Cruise:{...idle,Body:[9],UpperArmL:[29,0,-55],UpperArmR:[29,0,55],Roller:[-8],Head:[-7]},
};
const classics = c => ({...common, ...c.type === 'pico' ? robot : human});
export const posesFor = c => ({...classics(c), ...catalog(c).poses});
function flip(p) {
  return Object.fromEntries(Object.entries(p).map(([key,v]) => key === 'lift' ? [key,v] :
    [key.replace(/[LR]$/,s=>s==='L'?'R':'L'),[v[0],-v[1]||0,-v[2]||0]]));
}
function poseData(c,p) {
  // Keep Pico's short arms clear of its roller and the side of its shell.
  if (c.type !== 'pico' || p.Body?.length===4) return p;
  const result = {...p};
  // A high elbow would swing Pico's gripper through the wide monitor.
  if (p.ForearmR?.[2] === -65) {
    result.UpperArmR = [0,8,-5]; result.ForearmR = [0,7,-52]; result.Head = [0,10,-3];
  }
  if (p.UpperArmL?.[2] === 41) {
    result.UpperArmL = [0,0,26]; result.UpperArmR = [0,0,-26];
    result.ForearmL = [0,0,3]; result.ForearmR = [0,0,-3];
  }
  for (const s of ['L','R']) {
    const a = p['UpperArm'+s];
    if (a && Math.abs(a[2]) > 55) result['UpperArm'+s] = [a[0], a[1], Math.sign(a[2])*54];
  }
  return result;
}
export function poseRig(c,p) {
  placeBones(c);
  p = c.six?adaptSix(c,p,v=>v?.length===4?new Quaternion().fromArray(v).normalize():rotation(...(v||[]))):poseData(c,adaptPose(c,p));
  for (const [key,b] of Object.entries(c.joints)) {
    if(c.originalRig&&key.startsWith("Extra_"))continue;
    const v=p[key];
    if(c.type==='aria'&&key.startsWith('Pony')&&!v)continue;
    if (v || (!finger.test(key) && region(key)!=='Face')) {
      write(b,v?.length===4 ? new Quaternion().fromArray(v).normalize() : rotation(...(v || [])));
    }
  }
  for(const {shin,foot,local} of c.footTargets||[]){
    foot.position.copy(foot.parent.worldToLocal(shin.localToWorld(local.clone())));
  }
  if(p.hands){
    const thumb={Fist:'Tuck thumb',Point:'Lift thumb',Peace:'Lift thumb',Pinch:'Tuck thumb',Soft:'Relax',Open:'Open'};
    p.hands.forEach((style,i)=>grip(c,c.type==='biscuit'?thumb[style]:style,i?'Right':'Left'));
    expression(c,c.eyes && ['Angry','Focus','Laugh'].includes(p.expr)?'Squint':p.expr);
  }
  // Bake local ground contact into the pose, preserving intentional airtime.
  lift(c,0);
  c.group.updateMatrixWorld(true);
  const floor=supportHeight(c);
  if (floor!==null) { lift(c,(p.lift||0)-floor); return; }
  if (c.type === 'pico'||!c.joints.FootL||!c.joints.FootR) { lift(c,p.lift||0); return; }
  const soles = ['FootL','FootR'].map(k=>c.group.worldToLocal(c.joints[k].getWorldPosition(new Vector3())).y);
  c.sole ??= Math.min(...soles);
  lift(c, c.sole - Math.min(...soles) + (p.lift || 0));
}

export const actionsFor = c => ({...classicActions(c), ...catalog(c).actions});
function classicActions(c) {
  const set = classics(c);
  const face=(p,expr)=>({...p,expr});
  const clips = {
    Breathe:[3.8,idle,{...idle,Chest:[-4],Body:[-2],Head:[-3],UpperArmL:[0,0,-64],UpperArmR:[0,0,64]},idle],
    'Say no':[1.9,idle,{...idle,Head:[0,24]},{...idle,Head:[0,-24]},{...idle,Head:[0,16]},idle],
    Introduce:[3,idle,face(present,'Happy'),face(present,'Happy'),set['Open palms'],idle],
    Surprise:[2.2,idle,set['Look down'],face(startle,'Surprised'),face(startle,'Surprised'),idle],
    'Double take':[2.6,idle,listen, idle, face(listen,'Curious'),face(listen,'Curious'),idle],
    'High five':[2.1,idle,set['High five'],{...set['High five'],HandL:[65,0,-14]},set['High five'],idle],
    'Sway side to side':[3.1,idle,sway,idle,flip(sway),idle],
    'Blink twice':[2,idle,idle,face(idle,'Blink'),idle,idle,face(idle,'Blink'),idle,idle,idle],
    'Wink and wave':[2.5,idle,wave,face(wave,'Wink R'),wave,idle],
    'Wake up':[4,face(set['Look down'],'Sleepy'),face(set['Look down'],'Blink'),face(stretch,'Sleepy'),face(stretch,'Happy'),idle,face(set['Look down'],'Sleepy')],
    Hello:[2.4,idle,wave,{...wave,HandR:[0,0,24]},wave,{...wave,HandR:[0,0,24]},wave,idle],
    Nod:[1.8,idle,{...idle,Head:[-9]}, {...idle,Head:[17]}, {...idle,Head:[-5]}, idle],
    Look:[3.6,idle,set.Curious, idle, flip(set.Curious),idle],
    Celebrate:[2.6,idle,cheer,{...cheer,Head:[-5,0,12],UpperArmR:[0,0,-25]},cheer,idle],
    Bow:[2.8,idle,set.Bow,set.Bow,idle],
  };
  if (!hasFace(c) && !c.eyes) {
    delete clips['Blink twice'];
    delete clips['Wink and wave'];
  }
  if (c.type === 'pico') return {...clips,
    'Fly up':[2.4,idle,set['Lift off'],{...set['Lift off'],lift:.25,Head:[-5,18]},set['Lift off'],idle],
    'Radio check':[2.4,idle,set.Tune,flip(set.Tune),set.Tune,idle],
    'Self test':[3.2,idle,set.Calibrate,flip(set.Calibrate),set['Port open'],idle],
    'Slalom':[3.4,idle,set['Bank left'],idle,flip(set['Bank left']),idle],
    'Light signal':[2.3,idle,set.Beacon,flip(set.Beacon),set.Beacon,idle],
    Radar:[3.4,idle,set.Scan,flip(set.Scan),idle],
    Inspect:[2.6,idle,set.Service,set.Service,idle],
    // Pico has the lower cap of a wheel. Turning it 180 degrees buries it
    // inside the body. Rock the wheel and lean with the changing stride.
    Roll:[2.1,idle,...[[-8,7],[4,10],[-7,5]].map(([r,b])=>({...set.Cruise,Body:[b],Roller:[r]})),idle],
    Boot:[3.2,set.Standby,set.Standby,idle,set.Signal,idle,set.Standby],
  };
  const pass = {...idle,ThighR:[-28],ShinR:[56]};
  return {...clips,
    March:[1.8,idle,march,idle,flip(march),idle],
    Groove:[2.4,idle,dance,down,flip(dance),idle],
    'Jumping jacks':[1.7,idle,down,set['Air split'],down,idle],
    Lunges:[3.8,idle,lunge,idle,flip(lunge),idle],
    'Warm up':[4.4,idle,stretch,set['Side bend'],stretch,flip(set['Side bend']),stretch,idle],
    Skating:[2.8,idle,set.Skate,idle,flip(set.Skate),idle],
    Walk:[1.4,stride,pass,flip(stride),flip(pass),stride],
    Sprint:[0.94,run,{...pass,Spine:[14]},flip(run),{...flip(pass),Spine:[14]},run],
    Leap:[1.85,idle,down,jump,down,idle],
    Kick:[1.9,idle,set.Balance,flip(kick),set.Balance,idle],
    Squat:[2.2,idle,down,down,idle],
  };
}

// Action format v1. Only animated local channels belong in the clip. A
// character's placement, overall size, camera and lighting stay in the scene.
export function captureFrame(c) {
  const joints={};
  for(const [key,b] of Object.entries(c.joints)) {
    joints[key]=[...b.quaternion.toArray(),b.userData.stretch,b.userData.lid??1];
  }
  return {joints,look:c.look&&{...c.look},face:c.faceMesh?.morphTargetInfluences.slice(0,39),y:c.offset,positions:positionState(c),eyes:c.eyes?.values.slice()};
}
export function newAction(type,name,frames=[],duration=2,curve='smooth',loop=true) {
  return {format:'poseme.action.v1',type,name,frames,duration,curve,loop};
}
export function validAction(c,data) {
  if (!c?.studio || data?.format!=='poseme.action.v1' || data.type!==c.type ||
    typeof data.name!=='string' || !data.name.trim() || data.name.length>48 ||
    typeof data.loop!=='boolean' || !['smooth','linear'].includes(data.curve) ||
    !Number.isFinite(data.duration) || data.duration<.1 || data.duration>120 ||
    !Array.isArray(data.frames) || data.frames.length<2 || data.frames.length>601) return false;
  const keys=Object.keys(c.joints);
  return data.frames.every(f=>validLook(f?.look)&&Number.isFinite(f?.y) && Math.abs(f.y)<10 && f.joints && validPositions(f.positions) && Object.keys(f.positions||{}).every(k=>keys.includes(k)) &&
    (f.face===undefined||(c.faceMesh&&Array.isArray(f.face)&&f.face.length===39&&f.face.every(v=>Number.isFinite(v)&&v>=0&&v<=1)))&&
    (f.eyes===undefined || (c.eyes && Array.isArray(f.eyes) && f.eyes.length===2 &&
      f.eyes.every(v=>Number.isFinite(v) && v>=0 && v<=1.2))) &&
    Object.keys(f.joints).length===keys.length && keys.every(key=>{
      const q=f.joints[key];
      return Array.isArray(q) && q.length===6 && q.every(Number.isFinite) &&
        Math.abs(Math.hypot(q[0],q[1],q[2],q[3])-1)<.001 &&
        q[4]>=.29 && q[4]<=2.51 && q[5]>=.05 && q[5]<=2;
    }));
}
const tmpQ = new Quaternion();
export function applyFrame(c,a,b=a,f=0) {
  if(c.look||a.look||b.look)setLook(c,a.look,b.look,f,a.face,b.face);
  if(c.actorFace)blendFace(c,a.face??c.faceMesh.morphTargetInfluences,b.face??a.face??c.faceMesh.morphTargetInfluences,f,c.faceMesh.morphTargetInfluences);
  else if(c.six)morph(c,a.face,b.face,f);
  if(c.eyes) applyEyes(c,a.eyes??[1,1],b.eyes??[1,1],f);
  for (const [key,bone] of Object.entries(c.joints)) {
    const v=a.joints[key], w=b.joints[key];
    bone.quaternion.fromArray(v).slerp(tmpQ.fromArray(w),f).normalize();
    bone.userData.stretch=MathUtils.lerp(v[4],w[4],f);
    bone.userData.lid=MathUtils.lerp(v[5],w[5],f);
  }
  syncScale(c);
  placeBones(c,a.positions,b.positions,f);
  lift(c,MathUtils.lerp(a.y,b.y,f));
}
// Custom loops include a return segment. Built-ins already end on the first frame.
export function timeline(data) {
  const {frames,loop}=data;
  const first=frames[0],last=frames.at(-1);
  const closed=JSON.stringify(first.look)===JSON.stringify(last.look)&&JSON.stringify(first.face)===JSON.stringify(last.face)&&first.y===last.y && JSON.stringify(first.positions)===JSON.stringify(last.positions) && (first.eyes??[1,1]).every((v,i)=>v===(last.eyes?.[i]??1)) && Object.keys(first.joints).every(k=>
    first.joints[k].every((v,i)=>Math.abs(v-last.joints[k][i])<1e-6));
  return loop && !closed ? [...frames,first] : frames;
}
// Blink actions key the eyelids only. A closed starting face must reopen
// between blinks, without erasing its smile, brows or gaze.
function keyLids(frame,expr,c) {
  if(frame.look){
    if(frame.look.nativeBase&&c.faceMesh){
      const weights=frame.look.nativeBase.slice();
      for(const s of ['L','R'])weights[c.faceMesh.morphTargetDictionary['Blink.'+s]]=+(expr==='Blink'||expr==='Wink '+s);
      frame.look.nativeBase=weights;
      return
    }
    if(expr==='Blink'||expr==='Wink R')frame.look.ro=0;
    if(expr==='Blink')frame.look.lo=0;
    return
  }
  if(c.faceMesh){frame.face[c.faceMesh.morphTargetDictionary['Blink.L']]=+(expr==='Blink');frame.face[c.faceMesh.morphTargetDictionary['Blink.R']]=+(expr==='Blink'||expr==='Wink R');return}
  const open=(value,i)=>{
    if(expr==='Blink'||(expr==='Wink R' && i===1))return frame.eyes ? 0 : faces[expr][i];
    return value<.2 ? 1 : value;
  };
  if(frame.eyes) frame.eyes=frame.eyes.map(open);
  else ['EyeL','EyeR'].forEach((name,i)=>{
    const eye=frame.joints[name];
    if(eye)eye[5]=open(eye[5],i);
  });
}
// Classic leg clips have only 4 or 5 poses. With linearly interpolated
// height the feet can dip through the floor as the bent leg straightens.
// Bake the original timing on the same eight-way grid as smooth GLB export;
// raise only contacts below ground, leaving airtime and custom actions alone.
const legClips=new Set(['Walk','Sprint','Groove','Jumping jacks','Lunges','Skating','Leap','Squat']);
function supportBetween(c,frames,curve) {
  const result=[frames[0]];
  for(let i=0;i<frames.length-1;i++){
    for(let j=1;j<8;j++){
      const u=j/8, f=curve==='linear'?u:u*u*(3-2*u);
      applyFrame(c,frames[i],frames[i+1],f);
      c.group.updateMatrixWorld(true);
      const floor=supportHeight(c);
      if(floor!==null && floor<0) lift(c,c.offset-floor);
      result.push(captureFrame(c));
    }
    result.push(frames[i+1]);
  }
  return result;
}
// Measure heading in the actor's bind frame. Group and camera transforms
// stay independent. Apply one constant correction to preserve authored turns.
export function facingClip(c,clip){
  const root=c.joints.Root;
  const pivot=c.joints.Hips || c.joints.Body;
  function heading(){
    const q=read(root);
    if(pivot)q.multiply(read(pivot));
    return Math.hypot(q.y,q.w)<1e-6?new Quaternion():new Quaternion(0,q.y,0,q.w).normalize();
  }
  const saved=captureFrame(c), start=heading();
  applyFrame(c,clip.data.frames[0]);
  const delta=start.multiply(heading().invert());
  applyFrame(c,saved);
  const f=root.userData.frame;
  const local=f.clone().invert().multiply(delta).multiply(f).normalize();
  const frames=clip.data.frames.map(frame=>{
    const v=frame.joints.Root;
    const q=new Quaternion().fromArray(v).premultiply(local).normalize();
    const positions=frame.positions&&{...frame.positions};
    if(positions?.Root){
      const origin=new Vector3().fromArray(clip.data.frames[0].positions?.Root||root.userData.origin.toArray());
      positions.Root=new Vector3().fromArray(positions.Root).sub(origin).applyQuaternion(local).add(origin).toArray();
    }
    return {...frame,positions,joints:{...frame.joints,Root:[...q.toArray(),...v.slice(4)]}};
  });
  return makeClip(c,{...clip.data,frames});
}
export function makeClip(c, source) {
  let data=source;
  if (typeof source==='string') {
    const pack=catalog(c).byName[source];
    const [duration,...keys]=pack ? catalog(c).actions[source] : classicActions(c)[source];
    const initial=captureFrame(c), oldName=c.expr;
    const lids=!pack && (source==='Blink twice'||source==='Wink and wave');
    const frames=keys.map(p=>{
      applyFrame(c,initial);
      poseRig(c,p);
      if(p.expr && !p.hands && !lids) expression(c,p.expr);
      const frame=captureFrame(c);
      if(c.faceMesh&&(c.holdFace||initial.look))frame.face=initial.face.slice();
      if(lids) keyLids(frame,p.expr,c);
      return frame;
    });
    const curve=pack?.acting ? 'smooth' : pack || ['Walk','Sprint','Roll','Skating','March'].includes(source)?'linear':'smooth';
    const bake=pack?.acting || (!pack && legClips.has(source));
    const samples=bake ? supportBetween(c,frames,curve) : frames;
    applyFrame(c,initial); c.expr=oldName;
    data=newAction(c.type,source,samples,duration,bake?'linear':curve,pack?.loop ?? true);
    const credit=motionAttribution(pack?.source);
    if (credit) data.motionAttribution=credit;
  }
  // A body-only saved take inherits the selected expression, including speech.
  // Explicit facial keys always win. Keep the saved take immutable.
  if(c.look&&Array.isArray(data?.frames)&&data.frames.every(f=>f&&!f.look)&&
     data.frames.every(f=>JSON.stringify(f.face)===JSON.stringify(data.frames[0].face)&&JSON.stringify(f.eyes)===JSON.stringify(data.frames[0].eyes))){
    data={...data,frames:data.frames.map(f=>({...f,look:{...c.look}}))}
  }
  if(!validAction(c,data)) throw Error('Invalid action for '+(cast[c.type]?.[0]||c.type));
  const frames=timeline(data);
  return {data,duration:data.duration,sample(t) {
    const at=MathUtils.clamp(t,0,1)*(frames.length-1);
    const i=Math.min(Math.floor(at),frames.length-2),u=at-i;
    applyFrame(c,frames[i],frames[i+1],data.curve==='linear'?u:u*u*(3-2*u));
  }};
}

// One portable pose uses rotations in Studio character space. A skeleton's
// single pelvis maps to Hips, folded into Root on single-pivot target rigs.
const bodyKeys=['Hips','Spine','Chest','Neck','Head',...['L','R'].flatMap(side=>
  ['UpperArm','Forearm','Hand','Thigh','Shin','Foot'].map(k=>k+side))];
export function skeletonPose(c){
  const p={};
  const j=c.joints;
  const rot=k=>j[k]?read(j[k]):new Quaternion();
  for(const k of bodyKeys)p[k]=rot(k).toArray();
  p.Hips=rot('Root').multiply(rot('Hips')).multiply(rot('Body')).normalize().toArray();
  p.Chest=rot('Chest').multiply(rot('UpperChest')).normalize().toArray();
  for(const s of ['L','R'])p['UpperArm'+s]=rot('Shoulder'+s).multiply(rot('UpperArm'+s)).normalize().toArray();
  c.group.updateMatrixWorld(true);
  // Keep intentional airtime without copying the source character's leg length.
  p.lift=Math.max(0,supportHeight(c)??0);
  return p;
}
export function validSkeletonPose(p){
  return !!p&&Object.keys(p).length===bodyKeys.length+1&&Number.isFinite(p.lift)&&
    bodyKeys.every(k=>Array.isArray(p[k])&&p[k].length===4&&p[k].every(Number.isFinite)&&
      Math.abs(Math.hypot(...p[k])-1)<.001);
}
export function applySkeletonPose(c,p){
  if(!c?.studio||c.locked||!validSkeletonPose(p))return false;
  const before=captureFrame(c);
  try{
    poseRig(c,p);
    // Accessory, hair and cloth bones have no equivalent on the proxy.
    for(const [k,b] of Object.entries(c.joints))if(k.startsWith('Extra_')){
      b.quaternion.fromArray(before.joints[k]);
      if(before.positions?.[k])b.position.fromArray(before.positions[k]);
    }
    if(!Number.isFinite(c.offset)||Object.values(c.joints).some(b=>!b.quaternion.toArray().every(Number.isFinite)))
      throw Error('Invalid rig');
    return true;
  }catch{
    applyFrame(c,before);
    return false;
  }
}
