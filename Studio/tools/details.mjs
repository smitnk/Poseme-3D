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
globalThis.fetch=async p=>new Response(fs.readFileSync(new URL(p,web)));
// Run the shipping builders and pose controls in Node without the WebGL viewport.
const fetchModel=globalThis.fetch;
globalThis.fetch=(p,...args)=>String(p).startsWith('blob:')?import('node:buffer').then(({resolveObjectURL})=>new Response(resolveObjectURL(p))):fetchModel(p);
globalThis.createImageBitmap=async()=>({width:1,height:1});
const els=[];
class Element{
 constructor(){this.style={};this.classList={toggle(){},remove(){},add(){}};this.firstChild={};this.children=[];els.push(this)}
 insertBefore(){} setAttribute(k,v){this[k]=v} append(...kids){this.children.push(...kids)} prepend(...kids){this.children.unshift(...kids)}
 replaceChildren(...kids){this.children=kids}remove(){}setPointerCapture(){}addEventListener(){}removeEventListener(){}
 getBoundingClientRect(){return {x:0,y:0,width:100,height:100}}
 querySelector(s){const e=new Element();e.selector=s;return e}
 getContext(){return new Proxy({},{get:()=>()=>{}})}
}
globalThis.Option=class extends Element{constructor(text,value){super();this.text=text;this.value=value}};
globalThis.window=new Element();globalThis.document=Object.assign(new Element(),{createElement:()=>new Element(),createElementNS:()=>new Element()});
const main=fs.readFileSync(new URL('main.js',web),'utf8');
function section(from,to){
 const start=main.indexOf(from),end=main.indexOf(to,start+1);assert(start>=0&&end>start);return main.slice(start,end)
}
let custom=null;
const args={THREE:T,GLTFLoader,...await mod('studio.js'),...await mod('retarget.js'),...await mod('adapters.js'),...await mod('animated-import.js'),...await mod('biscuit-eyes.js'),...await mod('volume.js'),...await mod('characters.js'),...await mod('lib/sdf.js'),SkeletonUtils:await mod('lib/addons/utils/SkeletonUtils.js'),requestRender(){},safeGet(){return JSON.stringify(custom)},cel:false,D2R:Math.PI/180};
const builders=new Function(...Object.keys(args),section('const RIG =','// ---------- skeleton editor')+section('const IK_CHAINS','function dropIkTarget')+section('function charState','function viewState')+';return {buildGltf,buildRig,importModel,MODELS,STYLES,loader,ikChainFor,solveIK,charState,applyCharState,IMPORTS} ')(...Object.values(args));
const {buildGltf,buildRig,importModel,MODELS,STYLES,loader,ikChainFor,solveIK,charState,applyCharState,IMPORTS}=builders;
loader.loadAsync=async path=>loader.parseAsync(await (await fetchModel(path)).arrayBuffer(),'');
for(const type of ['biscuit','robot','claychibi','roundbuddy','michelle','gorilla','chibigirl','soldier','forgekid','snowbuddy']){
 const c=STYLES[type]?buildRig(type):await buildGltf(type);c.group.updateMatrixWorld(true);
 let id=0;c.group.traverse(m=>{
 if(!m.isMesh||m.userData.isDot||!m.geometry?.attributes?.position)return;
 const i=id++;if(m.isSkinnedMesh)m.skeleton.update();
 const b=new T.Box3().setFromObject(m,true);if(b.max.y<1.16)return;
 console.log(type,i,m.name,m.material.name,m.geometry.attributes.position.count,[...b.min.toArray(),...b.max.toArray()].map(a=>a.toFixed(2)).join(' '));
 })
}
