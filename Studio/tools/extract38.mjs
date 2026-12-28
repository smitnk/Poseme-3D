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
// Face center and half extents in Studio rest coordinates. Depth comes from
// rasterizing the actual skinned surfaces, then converting to head space.
const boxes={
 aria:[1.355,.195,.173],iris:[1.557,.15,.146],puff:[1.474,.22,.213],mallow:[1.48,.21,.202],mochi:[1.48,.26,.197],
 mallowFemale:[1.37,.168,.151],mochiFemale:[1.325,.21,.162],pip:[1.486,.185,.164],pear:[1.48,.21,.20],reed:[1.55,.169,.157],
 pebble:[1.39,.305,.267],loop:[1.535,.151,.159],bento:[1.5,.201,.189],pico:[1.32,.39,.316],biscuit:[1.444,.205,.196],
 xbot:[1.618,.076,.093],soldier:[1.594,.068,.067],michelle:[1.581,.083,.089],robot:[1.47,.405,.235,-.03],cesium:[1.594,.105,.102],figure:[1.602,.081,.098],
 claychibi:[1.388,.258,.245],forgekid:[1.27,.226,.172],gorilla:[1.464,.192,.172],roundbuddy:[1.414,.268,.23],snowbuddy:[1.385,.272,.246],
 poseme:[1.755,.18,.177],chibigirl:[1.646,.245,.22],blob:[1.03,.279,.194],female:[1.72,.174,.148],chibi:[1.269,.249,.243],mannequin:[1.81,.094,.12],stickbot:[1.744,.096,.095],squarebot:[1.70,.1,.10]
};
const result={},N=32;
for(const [type,[cy,w,h,cx=0]] of Object.entries(boxes)){
 const c=STYLES[type]?buildRig(type):await buildGltf(type);c.group.updateMatrixWorld(true);
 const head=c.joints.Head;
 const local=head.matrixWorld.clone().invert().multiply(new T.Matrix4().makeTranslation(cx,cy,0).scale(new T.Vector3(w,h,w)));
 let data=result[type]={w,h,cy,local:local.toArray()};
 const o=c.faceMesh;if(!o)continue;
 const p=new T.Vector3(),g=o.geometry;
 data.toMesh=o.matrixWorld.clone().invert().multiply(head.matrixWorld).toArray();
 data.xyz=Array.from({length:g.attributes.position.count},(_,i)=>{
   o.getVertexPosition(i,p).applyMatrix4(o.matrixWorld);
   return [(p.x-cx)/w,(p.y-cy)/h,p.z/w]});
 data.uv=Array.from(g.attributes.uv.array).filter((_,i)=>!(i%2));
 data.tri=Array.from(g.index.array);
}
fs.writeFileSync('coords.json',JSON.stringify(result))
