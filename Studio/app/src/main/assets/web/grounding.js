// A preset can rest on a hand, elbow, shin or toe, not just an ankle.
// Evaluate a small directional sample of each real skin. Resolve *once per
// generated key*, never on playback, export or a user's custom keyframes.
import { Matrix4, Vector3 } from 'three';
import { anchors } from './ground-anchors.js';

const cache = new WeakMap();

function prepare(c) {
  const rows = anchors[c.type], meshes=[];
  c.group.traverse(m=>{if(m.isSkinnedMesh)meshes.push(m)});
  if(!rows || !meshes.length || rows.length!==meshes.length) return null;
  const skin=meshes[0].skeleton;
  const p=new Vector3(),v=new Vector3();
  const offsets=[0], jointRows=[], values=[];
  for(const [i,[count,ids]] of rows.entries()) {
    const m=meshes[i], {position,skinIndex,skinWeight}=m.geometry.attributes;
    // These packs target the six bundled GLBs. Fall back to the ankle
    // solver if someone replaces a skin without regenerating its anchors.
    if(position.count!==count || m.bindMode!=='attached' || m.skeleton.bones.length!==skin.bones.length ||
      m.skeleton.bones.some((b,i)=>b!==skin.bones[i])) return null;
    for(const id of ids) {
      p.fromBufferAttribute(position,id).applyMatrix4(m.bindMatrix);
      for(let k=0;k<4;k++) {
        const weight=skinWeight.getComponent(id,k);
        if(!weight)continue;
        const j=skinIndex.getComponent(id,k);
        v.copy(p).applyMatrix4(m.skeleton.boneInverses[j]);
        jointRows.push(j*4);
        values.push(v.x*weight,v.y*weight,v.z*weight,weight);
      }
      offsets.push(jointRows.length);
    }
  }
  return {bones:skin.bones, offsets:new Uint32Array(offsets),
    jointRows:new Uint16Array(jointRows), values:new Float32Array(values),
    yRows:new Float64Array(skin.bones.length*4)};
}

const inverse=new Matrix4(), local=new Matrix4();
export function supportHeight(c) {
  if(!cache.has(c))cache.set(c,prepare(c));
  const probes=cache.get(c);
  if(!probes){
    if(!c.retarget||!Number.isFinite(c.sole))return null;
    c.group.updateMatrixWorld(true);
    const j=c.joints, p=new Vector3();
    const height=b=>c.group.worldToLocal(b.getWorldPosition(p)).y;
    let low=Math.min(...[j.FootL,j.FootR].filter(Boolean).map(height))-c.sole;
    for(const b of [j.HandL,j.HandR,j.ShinL,j.ShinR,j.Head,j.Hips||j.Root])
      if(b)low=Math.min(low,height(b)-(b===j.Head ? .11 : .045));
    return low;
  }
  const {bones,offsets,jointRows,values,yRows}=probes;
  // The character's transform belongs to the scene, not the exported action.
  inverse.copy(c.group.matrixWorld).invert();
  for(let i=0;i<bones.length;i++) {
    const e=local.multiplyMatrices(inverse,bones[i].matrixWorld).elements;
    const j=4*i;
    yRows[j]=e[1]; yRows[j+1]=e[5]; yRows[j+2]=e[9]; yRows[j+3]=e[13];
  }
  let min=Infinity;
  for(let i=1,k=0;i<offsets.length;i++){
    let y=0;
    while(k<offsets[i]) {
      const j=jointRows[k], a=k*4;
      y+=yRows[j]*values[a]+yRows[j+1]*values[a+1]+yRows[j+2]*values[a+2]+yRows[j+3]*values[a+3];
      k++;
    }
    min=Math.min(min,y);
  }
  return Number.isFinite(min)?min:null;
}
