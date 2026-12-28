// Studio bones have a local +Y long axis. Measure swing and axial twist
// independently from each rig's bind orientation, never from Euler angles.
import {Quaternion,Vector3,MathUtils} from 'three';
const ranges=[
  [/^Pony0[1-4]$/,60,32],
  [/^UpperArm[LR]$/,157,78], [/^Forearm[LR]$/,150,74], [/^Hand[LR]$/,80,55],
  [/^Thigh[LR]$/,128,52], [/^Shin[LR]$/,150,14], [/^Foot[LR]$/,60,34],
  [/^Shoulder[LR]$/,48,38], [/^Neck$/,43,45], [/^Head$/,65,76],
  [/^(Spine|Chest|UpperChest)$/,39,35], [/^(Hips|Body)$/,68,85],
  [/^(Index|Middle|Ring|Little|Thumb)\d[LR]$/,105,42]
];
const defaultAxis=new Vector3(0,1,0);
export function guardJoint(b,untwist=false){
  const rest=b?.userData?.nativeRest||b?.userData?.rest,limit=ranges.find(([re])=>re.test(b?.userData?.role||b?.name));
  if(!limit||!rest)return false;
  const local=rest.clone().invert().multiply(b.quaternion).normalize();
  const axis=b.userData.axis||defaultAxis;
  const projection=q=>axis.x*q.x+axis.y*q.y+axis.z*q.z;
  const t=projection(local);
  const twist=new Quaternion(axis.x*t,axis.y*t,axis.z*t,local.w).normalize();
  if(twist.w<0)twist.set(-twist.x,-twist.y,-twist.z,-twist.w);
  const swing=local.clone().multiply(twist.clone().invert()).normalize();
  const tilt=swing.angleTo(new Quaternion()),roll=2*Math.atan2(projection(twist),twist.w);
  const maxTilt=MathUtils.degToRad(limit[1]),maxRoll=untwist?0:MathUtils.degToRad(limit[2]);
  if(tilt<=maxTilt && Math.abs(roll)<=maxRoll)return false;
  if(tilt>maxTilt)swing.slerp(new Quaternion(),1-maxTilt/tilt);
  twist.setFromAxisAngle(axis,MathUtils.clamp(roll,-maxRoll,maxRoll));
  b.quaternion.copy(rest).multiply(swing).multiply(twist).normalize();
  return true;
}
