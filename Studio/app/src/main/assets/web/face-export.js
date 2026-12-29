import {weights as lidWeights} from './biscuit-eyes.js';
import {deform} from './original.js';
// Export actual deformed vertices. Each distinct keyed face is a glTF
// POSITION target. A LINEAR weights sampler also works in external players.
export async function bakeLook(c,g,anim,frames,data,accessor){
 const s=c.surface,n=frames.length-1;
 if(!s)throw Error('Load the matching Cast character for facial export');
 if(!s.parts)throw Error('No native facial mesh registered');
 const looks=[],ids=new Map(),keys=frames.map(f=>{
  const k=JSON.stringify(f.look||f.face||f.eyes||null);
  if(!ids.has(k))ids.set(k,looks.push(f)-1);
  return ids.get(k)
 });
 anim.extras={...anim.extras,posemeLooks:frames.map(f=>f.look??null),curve:data.curve,posemeFaces:c.faceMesh?frames.map(f=>f.face):undefined,posemeEyes:c.eyes?frames.map(f=>f.eyes):undefined};
 function vec(a){
  const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);
  for(let i=0;i<a.length;i++){min[i%3]=Math.min(min[i%3],a[i]);max[i%3]=Math.max(max[i%3],a[i])}
  return accessor(a,'VEC3',a.length/3,{min,max})
 }
 const nodes=[],count=Math.min(looks.length,c.type==='biscuit'?24:65),dense=looks.length>count;
 const samples=Array.from({length:count},(_,i)=>dense?looks[keys[Math.round(n*i/(count-1))]]:looks[i]);
 const width=count-1;
 const norm=x=>x?.replace(/[^a-z0-9]/gi,'');
 for(const p of s.parts){
  const id=parseInt(p.mesh.material.name);
  const node=g.nodes.findIndex(o=>o.mesh!=null&&(c.type==='biscuit'?o.mesh===(id===6?1:0):norm(o.name)===norm(p.mesh.name)));
  if(node<0)throw Error('Missing original mesh '+p.mesh.name);
  const obj=g.nodes[node],mesh=g.meshes[obj.mesh],pr=mesh.primitives[c.type==='biscuit'&&id<6?id-1:0];
  if(g.accessors[pr.attributes.POSITION].count!==p.src.attributes.position.count)throw Error('Face vertex mismatch');
  function position(f){
   if(f.look)return deform(c,p,f.look,new Float32Array(p.buf.length));
   const a=p.src.attributes.position.array.slice();
   const weights=f.face??(f.eyes&&Array.isArray(f.eyes)?lidWeights(f.eyes):p.mesh.morphTargetInfluences);
   p.src.morphAttributes.position?.forEach((d,j)=>{
    if(weights?.[j])for(let i=0;i<a.length;i++)a[i]+=weights[j]*d.array[i]
   });
   return a
  }
  const base=position(samples[0]);pr.attributes.POSITION=vec(base);
  obj.extras={...obj.extras,posemeExpression:true};delete obj.weights;
  if(!nodes.includes(node))nodes.push(node);
  if(!width){delete pr.targets;delete mesh.weights;if(mesh.extras)delete mesh.extras.targetNames;continue}
  pr.targets=samples.slice(1).map(v=>{
   const delta=position(v);for(let i=0;i<base.length;i++)delta[i]-=base[i];
   return {POSITION:vec(delta)}
  });
  mesh.weights=Array(width).fill(0);
  mesh.extras={...mesh.extras,targetNames:mesh.weights.map((_,i)=>'Expression_'+(i+1))};
 }
 if(!width)return;
 const steps=data.curve==='smooth'?8:1,len=n*steps+1;
 const times=new Float32Array(len),values=new Float32Array(len*width);
 for(let j=0;j<len;j++){
  times[j]=data.duration*j/(len-1);
  const u=dense?j*width/(len-1):j/steps,k=Math.min(Math.floor(u),dense?width-1:n-1),x=u-k;
  const f=steps===1?x:x*x*(3-2*x);
  for(const [i,w] of [[k,1-f],[k+1,f]]){
   const id=dense?i:keys[i];if(id)values[j*width+id-1]+=w
  }
 }
 const input=accessor(times,'SCALAR',len,{min:[0],max:[times[len-1]]});
 const output=accessor(values,'SCALAR',values.length);
 const sampler=anim.samplers.push({input,output,interpolation:'LINEAR'})-1;
 for(const node of nodes)anim.channels.push({sampler,target:{node,path:'weights'}});
}
