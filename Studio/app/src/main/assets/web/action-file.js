import {exportHair} from './salon.js';
import {bakeLook} from "./face-export.js";
import {blendFace} from './actor-faces.js';
import { motionAttribution } from './catalog.js';
import { exportEyes } from './biscuit-eyes.js';
import { jointKey } from './adapters.js';
// Keep the artist's original materials, skin and geometry. Append an animation
// to the original GLB, using skin joint indices to disambiguate Pico's mesh names.
import { Quaternion } from 'three';
import { cast, timeline, validAction } from './studio.js';

export async function animatedGLB(c,data) {
  if(!validAction(c,data)) throw Error('Invalid action');
  const response=await fetch(cast[c.type][1]);
  if(!response.ok) throw Error('Could not read character');
  const original=await response.arrayBuffer();
  const header=new DataView(original), length=header.getUint32(12,true);
  const gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(original,20,length)));
  const chunks=[new Uint8Array(original,28+length)];
  let bytes=chunks[0].length;
  const frames=timeline(data);
  // Extra samples approximate smoothstep easing in players using linear tracks.
  const baseSteps=data.curve==='smooth'?8:1;
  const inputs=new Map();
  const animation={name:data.name,channels:[],samplers:[]};
  const credit=motionAttribution(data.motionAttribution?.source);
  if (credit) animation.extras={posemeAttribution:credit};
  function append(values) {
    const view=gltf.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:values.byteLength})-1;
    bytes+=values.byteLength;
    chunks.push(new Uint8Array(values.buffer));
    return view;
  }
  function accessor(values,type,count,bounds={}) {
    return gltf.accessors.push({bufferView:append(values),componentType:5126,type,count,...bounds})-1;
  }
  function track(node,path,values,rest) {
    // Sample only nonlinear stretch channels densely. Preview interpolates
    // stretch first, then derives width; reversing these changes the shape.
    const dynamic=rest && values.some(v=>v[4]!==values[0][4]);
    const steps=dynamic ? 64 : baseSteps;
    const count=(frames.length-1)*steps+1;
    if(!inputs.has(count)){
      const times=Float32Array.from({length:count},(_,i)=>data.duration*i/(count-1));
      inputs.set(count,accessor(times,'SCALAR',count,{min:[0],max:[times[count-1]]}));
    }
    const width=path==='rotation'?4:3, output=new Float32Array(count*width);
    const qa=new Quaternion(),qb=new Quaternion();
    for(let i=0;i<count;i++) {
      const k=Math.min(Math.floor(i/steps),values.length-2);
      const a=values[k],b=values[k+1], u=i/steps-k;
      const f=data.curve==='linear'?u:u*u*(3-2*u);
      if(path==='rotation') {
        qa.fromArray(a).slerp(qb.fromArray(b),f).normalize();
        if(i>0 && qa.dot(qb.fromArray(output,(i-1)*4))<0) qa.set(-qa.x,-qa.y,-qa.z,-qa.w);
        qa.toArray(output,i*4);
      } else if(rest){
        const stretch=a[4]+(b[4]-a[4])*f, lid=a[5]+(b[5]-a[5])*f;
        const w=1/Math.sqrt(stretch);
        output.set([rest.x*w,rest.y*stretch,rest.z*lid*w],i*3);
      } else for(let j=0;j<width;j++) output[i*width+j]=a[j]+(b[j]-a[j])*f;
    }
    const sampler=animation.samplers.push({input:inputs.get(count),output:accessor(output,'VEC'+width,count),interpolation:'LINEAR'})-1;
    animation.channels.push({sampler,target:{node,path}});
  }
  for(const index of gltf.skins[0].joints) {
    const node=gltf.nodes[index],key=jointKey(c.type,node.name);
    const b=c.joints[key];
    if(!b || node.matrix) throw Error('Joint mismatch at '+key);
    const values=frames.map(f=>f.joints[key]);
    track(index,'rotation',values.map(v=>v.slice(0,4)));
    if(values.some(v=>v[4]!==1 || v[5]!==1)) {
      const s=b.userData.restScale;
      track(index,'scale',values,s);
    }
    if(key==='Root'||frames.some(f=>f.positions?.[key]))track(index,'translation',frames.map(f=>{
      const value=b.userData.origin.clone();
      if(f.positions?.[key])value.fromArray(f.positions[key]);
      if(key==='Root')value.addScaledVector(c.up,f.y);
      return value.toArray();
    }));
  }
  if(c.faceMesh&&!frames.some(f=>f.look)){
    const node=gltf.nodes.findIndex(n=>gltf.meshes[n.mesh]?.extras?.targetNames?.length>=39);
    if(node<0)throw Error('Expression mesh missing');
    const expr=gltf.meshes[gltf.nodes[node].mesh];
    expr.weights.length=39;expr.extras.targetNames.length=39;expr.primitives[0].targets.length=39;
    const steps=c.actorFace&&frames.length<80?8:baseSteps;
    const count=(frames.length-1)*steps+1,output=new Float32Array(count*39);
    if(!inputs.has(count)){
      const times=Float32Array.from({length:count},(_,i)=>data.duration*i/(count-1));
      inputs.set(count,accessor(times,'SCALAR',count,{min:[0],max:[times[count-1]]}));
    }
    for(let i=0;i<count;i++){
      const k=Math.min(Math.floor(i/steps),frames.length-2),u=i/steps-k;
      const f=data.curve==='linear'?u:u*u*(3-2*u);
      blendFace(c,frames[k].face??c.faceMesh.morphTargetInfluences,frames[k+1].face??c.faceMesh.morphTargetInfluences,f,output.subarray(i*39,i*39+39));
    }
    const sampler=animation.samplers.push({input:inputs.get(count),output:accessor(output,'SCALAR',output.length),interpolation:'LINEAR'})-1;
    animation.channels.push({sampler,target:{node,path:'weights'}});
  }
  if(c.eyes&&!frames.some(f=>f.look)) exportEyes(c,gltf,animation,frames,baseSteps,inputs.get((frames.length-1)*baseSteps+1),accessor,append);
  if(frames.some(f=>f.look))await bakeLook(c,gltf,animation,frames,data,accessor,append);
  exportHair(c,gltf,accessor);gltf.animations=[animation];
  gltf.buffers[0].byteLength=bytes;
  const json=new TextEncoder().encode(JSON.stringify(gltf));
  const padded=Math.ceil(json.length/4)*4;
  const result=new Uint8Array(28+padded+bytes);
  const head=new DataView(result.buffer);
  [0x46546c67,2,result.length,padded,0x4e4f534a].forEach((x,i)=>head.setUint32(i*4,x,true));
  result.fill(32,20,20+padded); result.set(json,20);
  head.setUint32(20+padded,bytes,true); head.setUint32(24+padded,0x004e4942,true);
  let offset=28+padded;
  for(const chunk of chunks) { result.set(chunk,offset); offset+=chunk.length; }
  return result;
}

// Store one record per action. Saving a copy never overwrites an earlier take.
let dbPromise;
export async function actionStore(op,arg) {
  if (!dbPromise) dbPromise=new Promise((resolve,reject)=>{
    const r=indexedDB.open('poseme.actions',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('takes',{autoIncrement:true});
    r.onerror=()=>reject(r.error);
    r.onsuccess=()=>resolve(r.result);
  }).catch(err=>{dbPromise=null;throw err;});
  const db=await dbPromise;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('takes',op==='list'?'readonly':'readwrite');
    const table=tx.objectStore('takes');
    if(op==='batch'){
      for(const entry of arg)table.add(entry);
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
      return;
    }
    const req=op==='list'?table.getAll():op==='add'?table.add(arg):table.delete(arg);
    const ids=op==='list'?table.getAllKeys():null;
    tx.oncomplete=()=>resolve(ids?req.result.map((data,i)=>({id:ids.result[i],data})).reverse():req.result);
    tx.onabort=()=>reject(tx.error);
  });
}
