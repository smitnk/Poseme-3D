import fs from 'node:fs';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const web=new URL('../app/src/main/assets/web/',import.meta.url);
registerHooks({resolve(s,ctx,next){return s==='three'?{shortCircuit:true,url:new URL('lib/three.module.min.js',web).href}:next(s,ctx)}});
const mod=s=>import(new URL(s,web));
const T=await import('three'),{GLTFLoader}=await mod('lib/addons/loaders/GLTFLoader.js');
const {jointKey}=await mod('adapters.js');
const {cast,initRig,poseRig,posesFor,actionsFor,makeClip,applyFrame,captureFrame,expression,grip,validAction}=await mod('studio.js');
globalThis.self=globalThis;
globalThis.ProgressEvent=class{};
import {execFileSync} from 'node:child_process';
const nativeFetch=globalThis.fetch;
globalThis.createImageBitmap=async blob=>{
 const data=Buffer.from(await blob.arrayBuffer()),size=512;
 return {width:size,height:size,pixels:execFileSync('convert',['-','-resize','512x512!','-depth','8','rgba:-'],{input:data,maxBuffer:2000000})};
};
globalThis.fetch=async p=>String(p).startsWith('blob:')?nativeFetch(p):new Response(fs.readFileSync(new URL(p,web)));
for(const type of ['mallow','mallowFemale','mochi','mochiFemale']){
 const root=(await new GLTFLoader().parseAsync(await (await fetch(cast[type][1])).arrayBuffer(),'')).scene;
 const c={type,group:new T.Group(),joints:{},dots:[],color:'#ffffff',squash:1,size:1,hose:false,bend:1,tubes:[],balls:[],hand:'relaxed',expr:'smile',studio:true}; c.group.add(root);
 root.updateMatrixWorld(true);root.traverse(o=>o.isSkinnedMesh&&o.skeleton.update());const box=new T.Box3().setFromObject(root,true),k=1.75/(box.max.y-box.min.y);root.scale.multiplyScalar(k);root.position.set(-(box.min.x+box.max.x)/2*k,-box.min.y*k,-(box.min.z+box.max.z)/2*k);root.updateMatrixWorld(true);
 root.traverse(o=>{if(o.isBone){o.userData={stretch:1,base:null,rest:o.quaternion.clone(),restScale:o.scale.clone()};o.name=jointKey(type,o.name);c.joints[o.name]=o;}});
 initRig(c);poseRig(c,posesFor(c)['T-pose']);poseRig(c,posesFor(c).Idle);
 console.log(type,Object.keys(c.joints).length);
 if(process.argv.includes('--render'))await (await import('../tools/render-node.mjs')).render(c,T,web);
 const {animatedGLB}=await mod('action-file.js'),{matchStudio,convert}=await mod('animated-import.js');
 if(process.argv.includes('--render'))continue;
 const base=captureFrame(c);
 for(const p of Object.values(posesFor(c))){
  poseRig(c,p); c.group.updateMatrixWorld(true);
  for(const j of Object.values(c.joints))assert(j.matrixWorld.elements.every(Number.isFinite));
 }
 applyFrame(c,base);
 for(const name of Object.keys(actionsFor(c)))assert(validAction(c,makeClip(c,name).data),name);
 console.log(type,Object.keys(actionsFor(c)).length,'actions passed');
 const {moods}=await mod('actor-faces.js');
 const {newAction}=await mod('studio.js');
 const walk=makeClip(c,'Walk');
 const frames=moods.map((name,i)=>{
   walk.sample(i/9);expression(c,name);
   const frame=captureFrame(c);
   assert.equal(frame.face[i],1);
   return frame;
 });
 const data=newAction(type,'Moving faces',frames,4,'smooth',false);
 const bytes=await animatedGLB(c,data);
 const g=await new GLTFLoader().parseAsync(bytes.buffer,'');
 assert.equal(await matchStudio(g),type);
 const imported=convert(c,g,0);
 assert(validAction(c,imported));
 const playback=makeClip(c,imported);
 for(let i=0;i<9;i++){
   playback.sample(i/8);
   assert(c.faceMesh.morphTargetInfluences[i]>.999,'roundtrip '+moods[i]);
 }
 playback.sample(1/16);
 assert(c.faceMesh.morphTargetInfluences[35]>.95,'mid blink');
 assert(c.faceMesh.morphTargetInfluences[37]>.95,'mid mouth');
 console.log(type,Object.keys(posesFor(c)).length,'poses and animated GLB round trip passed');
}
