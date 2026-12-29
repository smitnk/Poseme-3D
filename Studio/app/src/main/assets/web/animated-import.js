import {validLook} from "./face-surface.js";

// Embedded GLB playback and conversion for matching Studio armatures.
import {AnimationMixer,LoopOnce,Vector3,Quaternion} from 'three';
import {cast,newAction,validAction} from './studio.js';
import {jointKey} from './adapters.js';

function manifest(buf){
  const h=new DataView(buf);
  if(buf.byteLength<28||h.getUint32(0,true)!==0x46546c67||h.getUint32(4,true)!==2||
    h.getUint32(8,true)!==buf.byteLength||h.getUint32(16,true)!==0x4e4f534a)throw Error('Choose a binary GLB 2.0 file');
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,h.getUint32(12,true))));
  if([...(json.buffers||[]),...(json.images||[])].some(x=>x.uri&&!x.uri.startsWith('data:')))
    throw Error('Choose a self-contained GLB with embedded resources');
  return json;
}
export async function readAnimated(file,loader){
  if(file.size>128*1024*1024)throw Error('Choose a GLB under 128 MB');
  const buf=await file.arrayBuffer(), json=manifest(buf);
  if(!json.animations?.length)throw Error('No animation clips found. Use Import model for a still character.');
  const g=await loader.parseAsync(buf,'');
  if(!g.animations.some(playable))throw Error('No playable animation tracks found');
  return g;
}
export function playable(clip){
  return clip.tracks.length && Number.isFinite(clip.duration)&&clip.duration>0&&clip.validate();
}
export function player(scene,animation){
  const mixer=new AnimationMixer(scene),action=mixer.clipAction(animation);
  action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();
  return {duration:animation.duration,data:{name:animation.name,loop:false},
    sample(t){
      action.paused=false;action.enabled=true;
      mixer.setTime(Math.min(1,Math.max(0,t))*animation.duration);
      scene.updateMatrixWorld(true);
    },
    stop(){mixer.stopAllAction();mixer.uncacheRoot(scene)}
  };
}
function rig(json,type){
  const parent=new Map(),key=i=>jointKey(type,json.nodes[i].name||'');
  json.nodes.forEach((n,i)=>n.children?.forEach(j=>parent.set(j,i)));
  const ids=new Set(json.skins[0].joints);
  return new Map([...ids].map(i=>{
    const n=json.nodes[i],p=parent.get(i);
    return [key(i),[ids.has(p)?key(p):null,...(n.translation||[0,0,0]),...(n.rotation||[0,0,0,1]),...(n.scale||[1,1,1])]];
  }));
}
export async function matchStudio(g){
  const src=g.parser.json;
  if(src.skins?.length!==1)return null;
  const names=src.skins[0].joints.map(i=>src.nodes[i].name);
  let type=names.includes('LeftUpLeg')?'biscuit':names.some(n=>n?.startsWith('Piston'))?'pico':
    names.some(n=>n?.startsWith('UpperArm'))?(names.some(n=>n?.startsWith('Little'))&&src.skins[0].joints.length===57?'mallow':'mochi'):null;
  const actor=src.asset?.extras?.posemeCast;
  if(typeof actor==='string'&&Object.hasOwn(cast,actor)&&/^models\/0[1-6]-/.test(cast[actor][1]))type=actor;
  if(!type)return null;
  // The two newer variants share their original skeletons. Identify their additional meshes.
  if(['mallow','mochi'].includes(type) && ['Gathered hair','Swept fringe'].every(s=>src.meshes?.some(m=>m.name?.includes(s))))type+='Female';
  const ref=manifest(await (await fetch(cast[type][1])).arrayBuffer());
  const a=rig(src,type),b=rig(ref,type);
  if(a.size!==b.size||![...b].every(([k,v])=>a.has(k)&&v.every((x,i)=>i?Math.abs(x-a.get(k)[i])<.0001:x===a.get(k)[i])))return null;
  return type;
}
export function convert(c,g,index){
  const animation=g.animations[index],json=g.parser.json;
  const ids=new Set(json.skins[0].joints),nodes=new Map(),translations=new Set();
  g.scene.traverse(o=>{
    const id=g.parser.associations.get(o)?.nodes;
    if(ids.has(id))nodes.set(jointKey(c.type,json.nodes[id].name),o);
  });
  let face;
  if(c.faceMesh)g.scene.traverse(o=>{if(!o.userData.posemeExpression&&o.morphTargetInfluences?.length>=39)face=o});
  for(const {target} of json.animations[index].channels){
    if(["scale","weights"].includes(target.path)&&json.nodes[target.node]?.extras?.posemeExpression&&!ids.has(target.node))continue;
    if(face&&target.path==='weights'&&g.parser.associations.get(face)?.nodes===target.node)continue;
    if(!ids.has(target.node)||!['rotation','translation','scale'].includes(target.path))return null;
    if(target.path==='translation')translations.add(jointKey(c.type,json.nodes[target.node].name));
  }
  if(Object.keys(c.joints).some(k=>!nodes.has(k)))return null;
  const duration=animation.duration;
  if(duration<.1||duration>120)return null;

  const clip=player(g.scene,animation),frames=[];
  const meta=json.animations[index].extras,looks=meta?.posemeLooks;
  if(looks&&(!Array.isArray(looks)||looks.length<2||looks.length>602||!looks.every(validLook)))return null;
  // Sample exported Studio actions at their actual authored key times.
  // Reconstructing categorical visemes at 30 Hz caused a hard mouth switch.
  const count=looks?.length||Math.max(2,Math.min(601,1+Math.round(30*duration)));
  try{
    for(let i=0;i<count;i++){
      clip.sample(i/(count-1));
      const joints={},positions={};
      for(const [k,b] of Object.entries(c.joints)){
        const node=nodes.get(k),s=node.scale.clone().divide(b.userData.restScale);
        if(Math.abs(s.x-1/Math.sqrt(s.y))>.0001)return null;
        const lid=s.z*Math.sqrt(s.y);
        joints[k]=[...node.quaternion.clone().normalize().toArray(),Math.abs(s.y-1)<1e-5?1:s.y,Math.abs(lid-1)<1e-5?1:lid];
        if(translations.has(k))positions[k]=node.position.toArray();
      }
      const frame={joints,y:0,face:face?.morphTargetInfluences.slice(0,39)};
      if(looks){
        frame.look=looks[i]??undefined;
        const weights=meta.posemeFaces?.[i];
        if(c.faceMesh&&weights)frame.face=weights;
        if(c.eyes&&meta.posemeEyes?.[i])frame.eyes=meta.posemeEyes[i];
      }
      if(translations.size)frame.positions=positions;
      frames.push(frame);
    }
  }finally{clip.stop()}
  const name=(animation.name?.trim()||'Clip '+(index+1)).slice(0,48);
  const closed=frames.length===602;
  if(closed)frames.pop();
  const data=newAction(c.type,name,frames,duration,looks&&meta.curve==='smooth'?'smooth':'linear',closed);
  return validAction(c,data)?data:null;
}
// Cancel horizontal travel in the parent frame, keeping the vertical bounce.
export function inPlace(c,data){
  const keys=['Root','Hips','Body'].filter(k=>data.frames.some(f=>f.positions?.[k]));
  if(!keys.length)return null;
  const frames=data.frames.map(f=>{
    const positions={...f.positions};
    for(const k of keys){
      const b=c.joints[k],origin=b.userData.origin;
      const at=frame=>frame.positions?.[k]?new Vector3().fromArray(frame.positions[k]):origin.clone();
      const up=new Vector3(0,1,0).applyQuaternion(b.userData.frame.clone().invert());
      const first=at(data.frames[0]);
      positions[k]=first.clone().addScaledVector(up,at(f).sub(first).dot(up)).toArray();
    }
    return {...f,positions};
  });
  return {...data,frames};
}
