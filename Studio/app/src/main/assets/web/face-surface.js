import {originals,drive} from './original.js';
import {refine} from './refine.js';
import * as T from 'three';
import {fits} from './face-fits.js';
import {binds} from './face-bind.js';
import {channels,between} from './face-art.js';
import {blank,valid} from './face-bank.js';
export const supports=c=>!!c?.joints.Head&&Object.hasOwn(fits,c.type);
export const validLook=v=>v==null||valid(v);
function frame(type){const fit=fits[type],bind=binds[type];
  const local=new T.Matrix4().fromArray(bind.local);
  if(type==="michelle")local.elements[13]-=1.45;
  const grid=Uint8Array.from(atob(fit.map),x=>x.charCodeAt(0));
  const m=local.clone().invert().multiply(new T.Matrix4().fromArray(fit.matrix)).elements;
  const depth=(x,y)=>{
   const u=Math.max(0,Math.min(31.999,(x+1)*16)),v=Math.max(0,Math.min(31.999,(y+1)*16)),i=u|0,j=v|0,k=i+j*33,s=u-i,t=v-j;
   return m[14]+m[10]*((1-t)*(grid[k]*(1-s)+grid[k+1]*s)+t*(grid[k+33]*(1-s)+grid[k+34]*s))
  };
 return {depth,local}}
const cache=new Map();
function load(type,loader){
 if(!cache.has(type))cache.set(type,loader.loadAsync('rigs/'+type+'.glb').then(({scene})=>{
  const src=scene.children[0],geo=src.geometry,{depth,local}=frame(type);
  const base=geo.attributes.position.array.slice(),n=base.length;
  const keys=[];
  for(const [key,index] of Object.entries(src.morphTargetDictionary)){
   const a=geo.morphAttributes.position[index].array;
   const idx=[],val=[];
   for(let i=0;i<n;i+=3){
    if(a[i]){idx.push(i);val.push(a[i])}
    if(a[i+1]){idx.push(i+1);val.push(a[i+1])}
    // Re-project tangential deformations after mixing. Only radial keys
    // should contribute a direct depth offset.
    if(!a[i]&&!a[i+1]&&a[i+2]){idx.push(i+2);val.push(a[i+2])}
   }
   keys.push([key,new Uint16Array(idx),new Float32Array(val)])
  }
  for(let i=0;i<n;i+=3)base[i+2]-=depth(base[i],base[i+1]);
  return {base,keys,depth,local,color:geo.attributes.color,index:geo.index,original:src.userData.originalVertices};
 }).catch(e=>{cache.delete(type);throw e}));
 if(cache.size>6)cache.delete(cache.keys().next().value);
 return cache.get(type)
}
export function shape(s,a,b=a,t=0,out=s.pos.array){
 const {keys,base,depth}=s.rig,A=channels(a),B=a===b?A:channels(b);
 out.set(base);
 for(const [key,index,values] of keys){
  const w=A[key]+t*(B[key]-A[key]);if(!w)continue;
  for(let i=0;i<index.length;i++)out[index[i]]+=values[i]*w
 }
 for(let i=0;i<out.length;i+=3)out[i+2]+=depth(out[i],out[i+1]);
 return out
}
export async function initializeFace(c,loader){
 if(!supports(c)||c.surface)return;
 const list=[];
 c.group.traverse(m=>{if(m.isMesh&&!m.userData.isDot&&m.geometry?.attributes?.position)list.push(m)});
 const f=frame(c.type),parts=originals(c,f,list);
 if(parts){c.surface={rig:f,parts,active:false,last:'',mesh:parts[0].mesh,hide:[],original(){}};return}
 const rig=await load(c.type,loader),geometry=new T.BufferGeometry(),pos=new T.BufferAttribute(rig.base.slice(),3);
 pos.setUsage(T.DynamicDrawUsage);geometry.setAttribute('position',pos);geometry.setAttribute('color',rig.color.clone());geometry.setIndex(rig.index.clone());
 const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
 mat.userData.outlineParameters={visible:false};
 const hide=fits[c.type].hide.map(i=>list[i]).filter(m=>m&&m!==c.faceMesh);
 const mesh=new T.Mesh(geometry,mat);
 const s=c.surface={rig,geometry,mat,pos,mesh,hide,last:'',active:false,original(){if(c.rig)show(c,classic(c.expr))}};
  mesh.name='Facial controls';mesh.userData.char=c;mesh.userData.faceLayer=true;
  mesh.matrixAutoUpdate=false;mesh.matrix.copy(rig.local);mesh.visible=false;mesh.frustumCulled=false;
  c.joints.Head.add(mesh);
 if(list.length){refine(c,s,list)}
 if(c.rig)s.original()
}
function classic(expr){
 const v=blank();v.l=v.r=12;v.m=1;
 if(expr==='neutral')v.m=0;
 else if(expr==='sad'){v.m=5;v.lt=v.rt=-42}
 else if(expr==='angry'){v.l=v.r=4;v.lt=v.rt=70;v.m=7}
 else if(expr==='surprised'||expr==='wow'){v.l=v.r=1;v.m=4}
 else if(expr==='grin')v.m=2;else if(expr==='wink')v.l=3;
 else if(expr==='sleep')v.l=v.r=14;
 else if(expr==='laugh'){v.l=v.r=3;v.m=3}
 return v
}
function show(c,a,b=a,t=0){
 const s=c.surface;
 if(!s)return;
 if(s.parts){
  const key=JSON.stringify(t===0?a:t===1?b:[a,b,t]);
  if(!s.active||key!==s.last)drive(c,s,a,b,t);
  s.last=key;return
 }
 const {mesh,geometry,mat,pos}=s;
 if(!s.active){
  mesh.visible=true;s.hide.forEach(m=>m.visible=false);s.active=true;s.last=''
 }
 const key=JSON.stringify(t===0?a:t===1?b:[a,b,t]);
 if(key===s.last)return;
 shape(s,a,b,t);
 if(s.toMesh)pos.applyMatrix4(s.toMesh);
 pos.needsUpdate=true;s.last=key;
}
function restore(c){
 const s=c.surface;if(!s?.active)return;
 if(s.parts){for(const p of s.parts)p.mesh.geometry=p.src;s.active=false;s.last='';return}
 if(c.rig)return s.original();
 s.mesh.visible=false;
 s.hide.forEach(m=>m.visible=true);s.active=false;s.last=''
}
function nativeLook(c,weights){
 const v=blank();
 if(c.faceMesh)v.nativeBase=weights||c.faceMesh.morphTargetInfluences.slice(0,39);
 else if(c.rig)return classic(c.expr);
 else v.i=0;
 return v
}
export function setLook(c,a,b,t=0,aw,bw){
 if(!supports(c))return;
 if(arguments.length<3)b=a;
 delete c.faceTween;
 if((!a&&!b)||(!a&&t===0)||(!b&&t===1)){c.look=undefined;restore(c);return}
 a??=nativeLook(c,aw);b??=nativeLook(c,bw);
 c.look=t===0?a:t===1?b:between(a,b,t);
 show(c,a,b,t)
}
export function transition(c,end,request){
 const start=c.look||nativeLook(c);
 const s=c.surface;
 // A second tap can interrupt a transition. Start it at the displayed
 // coordinates, while keeping the chosen end state for Save / Add frame.
 const from=c.faceTween&&s?.active&&s.parts?new Map(s.parts.map(p=>[p,p.geometry.attributes.position.array.slice()])):null;
 c.look=end;c.faceTween={start,end,from,when:performance.now()};request()
}
export function animateLooks(chars,request){
 for(const c of chars){
  const f=c.faceTween;if(!f)continue;
  const t=Math.min(1,(performance.now()-f.when)/235);
  const u=t*t*(3-2*t);
  if(f.from&&t<1){drive(c,c.surface,f.start,f.end,u,f.from);c.surface.last=''}
  else show(c,f.start,f.end,u);
  if(t===1)delete c.faceTween;else request()
 }
}
export function flipLook(c){
 if(!c.look)return;
 const v={...c.look};
 for(const suffix of ['','o','b','t','x','y']){
  v['r'+suffix]=c.look['l'+suffix];v['l'+suffix]=c.look['r'+suffix];
 }
 for(const key of ['x','lx','rx','skew'])v[key]*=-1;
 setLook(c,v)
}
