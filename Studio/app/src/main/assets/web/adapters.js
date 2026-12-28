// Rig adapters for Poseme's character-space channels, not changes to the GLBs.
import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

// Three's GLTFLoader removes periods from node names. Use the same mapping on
// the cloned edit rig and the original, indexed skin nodes in animated exports.
const biscuit = { Hips:'Root', Spine1:'Chest', Spine2:'UpperChest' };
for (const [prefix, side] of [['Left','L'], ['Right','R']]) {
  for (const [bone, control] of Object.entries({
    Arm:'UpperArm', ForeArm:'Forearm', Hand:'Hand',
    HandThumb1:'Thumb1', HandThumb2:'Thumb2',
    UpLeg:'Thigh', Leg:'Shin', Foot:'Foot', ToeBase:'Toes'
  })) biscuit[prefix+bone] = control+side;
}
export function jointKey(type, name) {
  const key = name.replaceAll('.','');
  return type === 'biscuit' && Object.hasOwn(biscuit,key) ? biscuit[key] : key;
}

export function hasFace(c) { return !c.retarget && c.type !== 'biscuit'; }
const thumbGrips = {
  Open:[0,0,0], Relax:[5,-8,-6], 'Lift thumb':[-7,23,12], 'Tuck thumb':[16,-18,-20]
};
export function gripOptions(c) {
  return c.type === 'biscuit' ? Object.keys(thumbGrips) : null;
}
export function adaptGrip(c, style, side, write) {
  if (c.type !== 'biscuit') return false;
  // Biscuit's mitten has a two-link thumb only. Never curl the whole wrist
  // to simulate a fist or give the impression of moving absent fingers.
  const [fan, base, tip] = thumbGrips[style] || thumbGrips.Open;
  for (const hand of ['L','R']) {
    if (side !== 'Both' && side[0] !== hand) continue;
    const s = hand === 'L' ? 1 : -1;
    write(c.joints['Thumb1'+hand], rotation([0,s*fan,s*base]));
    write(c.joints['Thumb2'+hand], rotation([0,0,s*tip]));
  }
  return true;
}

// The built-in presets use XYZ degrees; imported clips use normalized XYZW.
const { degToRad, clamp } = MathUtils;
function rotation(v) {
  if (!v) return new Quaternion();
  if (v.length === 4) return new Quaternion().fromArray(v).normalize();
  const [x=0,y=0,z=0] = v;
  return new Quaternion().setFromEuler(new Euler(degToRad(x),degToRad(y),degToRad(z)));
}
function combine(...parts) {
  const q = new Quaternion();
  for (const part of parts) if (part) q.multiply(rotation(part));
  return q.normalize();
}

function directArms(p) {
  const result = {...p};
  for (const side of ['L','R']) {
    const shoulder = p['Shoulder'+side], arm = 'UpperArm'+side;
    if (shoulder) result[arm] = combine(shoulder,p[arm]).toArray();
  }
  return result;
}

// Pico has a wide screen above its short arms. Retarget arm directions in
// body space, not elbow Euler angles, so a high reach opens outward rather
// than driving the gripper through the monitor. Direction is invariant to
// quaternion sign changes across the source clip.
function robotReach(q,s) {
  const d = new Vector3(s,0,0).applyQuaternion(q);
  const pitch = Math.asin(.9*d.y) * (d.y>0 ? .32 : .78);
  const yaw = Math.asin(.89*d.z);
  return new Quaternion().setFromEuler(new Euler(0,-s*yaw,s*pitch));
}

function stride(p,side) {
  let z = 0, x = 0;
  for (const [part,weight] of [['Thigh',.62],['Shin',.24],['Foot',.1],['Toes',.04]]) {
    const d = new Vector3(0,-1,0).applyQuaternion(rotation(p[part+side]));
    z += d.z*weight;
    x += d.x*weight;
  }
  return {z,x};
}

function robotPose(p) {
  const out = directArms(p);
  // Only the lower cap of Pico's roller is modelled. Rock it gently with the
  // incoming stride instead of spinning a partial sphere through the shell.
  const l = stride(p,'L'), r = stride(p,'R');
  const rock = clamp(7*(l.z-r.z) + 2*(l.z+r.z),-9,9);
  const bank = clamp(5*(l.x+r.x) + 2*(l.x-r.x),-6,6);
  const torso = combine(p.Hips,p.Spine,p.Chest,p.UpperChest);
  const fwd = new Vector3(0,0,1).applyQuaternion(torso);
  const up = new Vector3(0,1,0).applyQuaternion(torso);
  const turn = Math.atan2(fwd.x,fwd.z);
  const roll = -up.x*Math.cos(turn) + up.z*Math.sin(turn);
  const pitch = -fwd.y*.16;
  out.Body = new Quaternion().setFromEuler(new Euler(
    pitch, turn, roll*.14 + degToRad(bank), 'YXZ'
  )).toArray();
  out.Roller = p.Roller || new Quaternion().setFromEuler(new Euler(
    clamp(degToRad(rock) - pitch*.45,-.15,.15), 0, -degToRad(bank)*.5
  )).toArray();
  // A large downward nod puts the bottom edge of the monitor inside the
  // shell. Keep the original gaze heading but reduce pitch and lateral tilt.
  const head = new Euler().setFromQuaternion(rotation(p.Head),'YXZ');
  head.x *= .36; head.z *= .36;
  out.Head = new Quaternion().setFromEuler(head).toArray();
  for (const side of ['L','R']) {
    const s = side==='L' ? 1 : -1;
    const arm = 'UpperArm'+side, fore = 'Forearm'+side;
    const a = rotation(out[arm]);
    const upper = robotReach(a,s);
    const lower = robotReach(a.multiply(rotation(p[fore])),s);
    out[arm] = upper.toArray();
    const hand = 'Hand'+side;
    if (p[hand]) out[hand] = new Quaternion().slerp(rotation(p[hand]),.44).toArray();
    out[fore] = upper.invert().multiply(lower).normalize().toArray();
  }
  return out;
}

export function adaptPose(c,p) {
  if(c.retarget){
    const j=c.joints,out={...p};
    if(!j.Hips && p.Hips)out.Root=combine(p.Root,p.Hips).toArray();
    if(!j.UpperChest && p.UpperChest)out.Chest=combine(p.Chest,p.UpperChest).toArray();
    if(!j.Chest && out.Chest)out.Spine=combine(p.Spine,out.Chest).toArray();
    if(!j.Spine && j.Chest && p.Spine)out.Chest=combine(p.Spine,out.Chest).toArray();
    if(!j.Neck && p.Neck)out.Head=combine(p.Neck,p.Head).toArray();
    for(const s of ['L','R'])if(!j['Shoulder'+s] && p['Shoulder'+s])
      out['UpperArm'+s]=combine(p['Shoulder'+s],p['UpperArm'+s]).toArray();
    return out;
  }
  if (c.type === 'biscuit') {
    // Hips IS the top-level skin joint. Keep the pivot at the pelvis, not
    // the ground, and fold any clavicle movement into the direct arm joints.
    const out = directArms(p);
    if (p.Hips) out.Root = p.Root ? combine(p.Root,p.Hips).toArray() : p.Hips;
    return out;
  }
  // Leave native Pico controls and the existing degree-based presets alone.
  if (c.type === 'pico' && !p.Body && Object.values(p).some(v => v?.length === 4 && typeof v !== 'string')) {
    return robotPose(p);
  }
  return p;
}
