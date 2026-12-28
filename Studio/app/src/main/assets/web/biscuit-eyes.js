// Biscuit's eyes are recessed in the same skin as the face. Deform the original
// vertices, including the adjoining clay, rather than covering them with decals.
import { BufferAttribute, MathUtils } from 'three';
import { facePack } from './face-pack.js';

const shapes = ['Blink_L','Blink_R','Wide_L','Wide_R'];
const neutral = [1,1];
const styles = {
  Neutral:neutral, Blink:[0,0], 'Wink L':[0,1], 'Wink R':[1,0],
  Wide:[1.2,1.2], Squint:[.27,.27], Sleepy:[.44,.44],
  Curious:[1.17,.58], Suspicious:[.46,.78], Happy:[.72,.72]
};
// Biscuit has two independent lid values, not a jaw or eyebrow skeleton.
// Keep a well-spaced subset of the imported projections (Euclidean distance
// >= .10 on the two openings) rather than filling the panel with aliases.
for(const name of ['Air kiss','Thinking','Lower brow L','Lower brow R','Heavy effort',
    'Wide eye R','Wide eye L','Stunned','Broad smile','Sad surprise','Pensive','Pleading','Cheeky smile']) {
  styles[name] = facePack[name].lids.map(v=>Math.min(v,1.2));
}
export function faceOptions(c) { return c.eyes ? Object.keys(styles) : null; }
export function eyeExpression(c,name) {
  const key = name === 'Surprised' ? 'Wide' : name;
  applyEyes(c,styles[key] || neutral);
  c.expr = styles[key] ? key : 'Neutral';
}
export function mirrorEyes(c) { applyEyes(c,[c.eyes.values[1],c.eyes.values[0]]); }

export function weights([l,r]=neutral) {
  return [Math.max(0,1-l), Math.max(0,1-r), Math.max(0,5*(l-1)), Math.max(0,5*(r-1))];
}
export function applyEyes(c,a=neutral,b=a,f=0) {
  c.eyes.values = a.map((v,i)=>MathUtils.clamp(MathUtils.lerp(v,b[i],f),0,1.2));
  const w = weights(c.eyes.values);
  for (const mesh of c.eyes.meshes) {
    for (let i=0;i<w.length;i++) mesh.morphTargetInfluences[i] = w[i];
  }
}

// Coordinates are in the artist's 1022-unit reference, converted to the
// original GLB mesh space. Preserve relief by following the spherical head.
const unit = 1.7/1022;
const centerY = (1093-205)*unit;
const domeY = (1093-231.6)*unit;
function surface(x,y) {
  return 159.2*unit*Math.sqrt(Math.max(.01,
    1-(x/(162.35*unit))**2 - ((y-domeY)/(160.1*unit))**2));
}
function delta(x,y,z,side,wide) {
  const dx = Math.abs(x-side*58.2*unit), dy = y-centerY;
  const w = (1-MathUtils.smoothstep(dx,.022,.080)) *
            (1-MathUtils.smoothstep(Math.abs(dy),.057,.094));
  // Leave the closed lid a narrow line: fully collapsing it would fold the rim.
  const shift = (wide ? .19 : -.885)*dy*w;
  const dome = surface(x,y);
  const relief = wide ? 0 : -.60*w*(z-dome);
  return [shift, surface(x,y+shift)-dome+relief];
}
function shape(g,i) {
  const p=g.attributes.position,n=g.attributes.normal;
  const side=i%2===0 ? 1 : -1, wide=i>=2;
  const pos=new BufferAttribute(new Float32Array(p.count*3),3);
  const norm=new BufferAttribute(new Float32Array(p.count*3),3);
  pos.name=norm.name=shapes[i];
  for(let j=0;j<p.count;j++) {
    const x=p.getX(j),y=p.getY(j),z=p.getZ(j);
    if (z<.105 || Math.abs(y-centerY)>=.094 || Math.abs(x-side*58.2*unit)>=.080) continue;
    const [dy,dz]=delta(x,y,z,side,wide);
    pos.setXYZ(j,0,dy,dz);
    // Transform normals by the inverse transpose of the local deformation.
    // Coincident positions still agree across material/UV seams.
    const e=.000001;
    const [yx,zx]=delta(x+e,y,z,side,wide);
    const [yy,zy]=delta(x,y+e,z,side,wide);
    const [,zz]=delta(x,y,z+e,side,wide);
    const nz=n.getZ(j)/(1+(zz-dz)/e);
    const ny=(n.getY(j)-nz*(zy-dz)/e)/(1+(yy-dy)/e);
    const nx=n.getX(j)-ny*(yx-dy)/e-nz*(zx-dz)/e;
    const k=1/Math.hypot(nx,ny,nz);
    norm.setXYZ(j,k*nx-n.getX(j),k*ny-n.getY(j),k*nz-n.getZ(j));
  }
  g.morphAttributes.position.push(pos);
  g.morphAttributes.normal.push(norm);
}

export function initEyes(c,root) {
  if(c.type!=='biscuit') return;
  const meshes=[];
  root.traverse(m=>{
    if(!m.isSkinnedMesh) return;
    const id=parseInt(m.material.name,10);
    if(id>=1 && id<=3) meshes[id-1]=m;
  });
  if(![56655,3010,1152].every((n,i)=>meshes[i]?.geometry.attributes.position.count===n)) return;
  for(const mesh of meshes) {
    // The source scene may be shared with other cast instances.
    const g=mesh.geometry=mesh.geometry.clone();
    g.morphTargetsRelative=true;
    g.morphAttributes={position:[],normal:[]};
    for(let i=0;i<shapes.length;i++) shape(g,i);
    mesh.updateMorphTargets();
  }
  c.eyes={meshes,values:neutral.slice()};
}

// Sparse targets keep the untouched torso, feet and mouth out of the payload.
// glTF still requires a complete list of targets for every primitive.
function sparse(gltf,append,count,attr) {
  const entry={type:'VEC3',componentType:5126,count,min:[0,0,0],max:[0,0,0]};
  const indices=[],values=[];
  if(attr) for(let i=0;i<count;i++) {
    const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i);
    if (!x && !y && !z) continue;
    indices.push(i);
    for(const [j,v] of [x,y,z].entries()) {
      values.push(v);
      entry.min[j]=Math.min(entry.min[j],v);
      entry.max[j]=Math.max(entry.max[j],v);
    }
  }
  if (indices.length) entry.sparse={
    count:indices.length,
    indices:{bufferView:append(new Uint32Array(indices)),componentType:5125},
    values:{bufferView:append(new Float32Array(values))}
  };
  return gltf.accessors.push(entry)-1;
}
export function exportEyes(c,gltf,animation,frames,steps,input,accessor,append) {
  if(!c.eyes || !frames.some(frame=>frame.eyes?.some(v=>v!==1))) return;
  const mesh=gltf.meshes[0];
  const node=gltf.nodes.findIndex(n=>n.mesh===0);
  mesh.weights=shapes.map(()=>0);
  mesh.extras={...mesh.extras,targetNames:shapes};
  for(const [j,p] of mesh.primitives.entries()) {
    const targets=c.eyes.meshes[j]?.geometry.morphAttributes;
    const count=gltf.accessors[p.attributes.POSITION].count;
    p.targets=shapes.map((_,i)=>({
      POSITION:sparse(gltf,append,count,targets?.position[i]),
      NORMAL:sparse(gltf,append,count,targets?.normal[i])
    }));
  }
  // The closed and wide shapes influence opposite sides of 1. Add an
  // exact neutral key when crossing 1, so both targets never fire together.
  const duration=gltf.accessors[input].max[0], keys=new Map();
  const subdivisions=steps===1 ? 1 : 64;
  for(let k=0;k<frames.length-1;k++) {
    const a=frames[k].eyes??neutral,b=frames[k+1].eyes??neutral;
    const samples=Array.from({length:subdivisions+1},(_,i)=>i/subdivisions);
    for(const j of [0,1]) if((a[j]-1)*(b[j]-1)<0) {
      const t=(1-a[j])/(b[j]-a[j]);
      // Inverse smoothstep gives the precise elapsed fraction for this value.
      samples.push(steps===1 ? t : .5-Math.sin(Math.asin(1-2*t)/3));
    }
    for(const u of samples.sort((l,r)=>l-r)) {
      const f=steps===1?u:u*u*(3-2*u);
      const time=Math.fround(duration*(k+u)/(frames.length-1));
      keys.set(time,weights(a.map((v,j)=>MathUtils.lerp(v,b[j],f))));
    }
  }
  const times=Float32Array.from(keys.keys());
  input=accessor(times,'SCALAR',times.length,{min:[0],max:[duration]});
  const output=Float32Array.from([...keys.values()].flat());
  const sampler=animation.samplers.push({input,output:accessor(output,'SCALAR',output.length),interpolation:'LINEAR'})-1;
  animation.channels.push({sampler,target:{node,path:'weights'}});
}
