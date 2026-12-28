import fs from 'node:fs';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const web=process.env.POSEME_WEB?new URL('file://'+process.env.POSEME_WEB+'/'):new URL('../app/src/main/assets/web/',import.meta.url);
registerHooks({resolve(s,ctx,next){return s==='three'?{shortCircuit:true,url:new URL('lib/three.module.min.js',web).href}:next(s,ctx)}});
const mod=s=>import(new URL(s,web));
const T=await import('three'),{GLTFLoader}=await mod('lib/addons/loaders/GLTFLoader.js');
globalThis.self=globalThis;
globalThis.ProgressEvent=class{};
const {initializeFace,shape}=await mod('face-surface.js'),{bank,blank}=await mod('face-bank.js'),{fits}=await mod('face-fits.js');
const loader=new GLTFLoader();
loader.loadAsync=async path=>loader.parseAsync(await new Response(fs.readFileSync(new URL(path,web))).arrayBuffer(),'');
import {createHash} from 'node:crypto';
assert.equal(bank.length,139);
for(const type of Object.keys(fits)){
 const head=new T.Group(),c={type,joints:{Head:head},group:head};
 await initializeFace(c,loader);
 const s=c.surface,buf=s.pos.array,hashes=new Map();
 const write=a=>fs.writeSync(1,Buffer.from(a.buffer));
 const idx=s.geometry.index.array;
 write(new Uint32Array([buf.length/3,idx.length/3,bank.length]));write(new Uint32Array(idx));write(s.geometry.attributes.color.array);
 const pts=[];
 for(let y=-16;y<=16;y++)for(let x=-16;x<=16;x++)pts.push(x/16,y/16,s.rig.depth(x/16,y/16));
 write(new Float32Array(pts));
 const result=[];
 for(const {name,v} of bank){
  shape(s,v);write(buf);
  const h=createHash('sha256').update(buf).digest('hex');
  if(hashes.has(h))result.push([name,hashes.get(h)]);
  hashes.set(h,name);
  for(const a of [-.75,0,.75]){
   let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
   const ca=Math.cos(a),sa=Math.sin(a);
   for(let i=0;i<buf.length;i+=3){
    const x=buf[i]*ca+buf[i+2]*sa,y=buf[i+1];
    left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y);
   }
   assert(right-left>.3&&top-bottom>.5&&right-left<6&&top-bottom<4,type+name)
  }
 }
 console.error(type,hashes.size,JSON.stringify(result));
}
