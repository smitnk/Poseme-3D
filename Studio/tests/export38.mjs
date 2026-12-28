import fs from 'node:fs';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const web=process.env.POSEME_WEB?new URL('file://'+process.env.POSEME_WEB+'/'):new URL('../app/src/main/assets/web/',import.meta.url);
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
for(const type of Object.keys(cast)){
 const root=(await new GLTFLoader().parseAsync(await (await fetch(cast[type][1])).arrayBuffer(),'')).scene;
 const c={type,group:new T.Group(),joints:{},dots:[],color:'#ffffff',squash:1,size:1,hose:false,bend:1,tubes:[],balls:[],hand:'relaxed',expr:'smile',studio:true}; c.group.add(root);
 root.updateMatrixWorld(true);root.traverse(o=>o.isSkinnedMesh&&o.skeleton.update());const box=new T.Box3().setFromObject(root,true),k=1.75/(box.max.y-box.min.y);root.scale.multiplyScalar(k);root.position.set(-(box.min.x+box.max.x)/2*k,-box.min.y*k,-(box.min.z+box.max.z)/2*k);root.updateMatrixWorld(true);
 root.traverse(o=>{if(o.isBone){o.userData={stretch:1,base:null,rest:o.quaternion.clone(),restScale:o.scale.clone()};o.name=jointKey(type,o.name);c.joints[o.name]=o;}});
 initRig(c);poseRig(c,posesFor(c)['T-pose']);poseRig(c,posesFor(c).Idle);
 const {animatedGLB}=await mod('action-file.js'),{matchStudio,convert,player}=await mod('animated-import.js');
 const {bank}=await mod('face-bank.js'),{initializeFace,setLook}=await mod('face-surface.js');
 const loader=new GLTFLoader();
 loader.loadAsync=async path=>loader.parseAsync(await (await fetch(path)).arrayBuffer(),'');
 await initializeFace(c,loader);setLook(c,bank[2].v);
 const d=makeClip(c,'Hello').data;d.loop=false;
 d.frames.forEach((f,i)=>f.look=bank[Math.round(2*i/(d.frames.length-1))].v);
 const b=await animatedGLB(c,d),g=await loader.parseAsync(b.buffer,'');
 let face;g.scene.traverse(m=>{if(m.isMesh&&m.userData.posemeExpression)face=m});
 assert(face);assert.equal(face.morphTargetInfluences.length,2);
 const clip=player(g.scene,g.animations[0]);clip.sample(0);assert(face.morphTargetInfluences[1]<.01);clip.sample(1);assert(face.morphTargetInfluences[1]>.98);clip.stop();
 const back=convert(c,g,0);assert(back&&back.frames.at(-1).look.l===7);assert.equal(await matchStudio(g),type);
 fs.mkdirSync('examples',{recursive:true});fs.writeFileSync('examples/'+type+'.glb',b);
 console.log('PASS',type);
}
