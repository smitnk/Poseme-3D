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
 xbot:[1.618,.076,.093],soldier:[1.594,.068,.067],michelle:[1.53,.072,.076],robot:[1.401,.35,.159,-.066],cesium:[1.594,.105,.102],figure:[1.602,.081,.098],
 claychibi:[1.388,.258,.245],forgekid:[1.27,.226,.172],gorilla:[1.464,.192,.172],roundbuddy:[1.414,.268,.23],snowbuddy:[1.385,.272,.246],
 poseme:[1.755,.18,.177],chibigirl:[1.646,.245,.22],blob:[1.03,.279,.194],female:[1.72,.174,.148],chibi:[1.269,.249,.243],mannequin:[1.81,.094,.12],stickbot:[1.744,.096,.095],squarebot:[1.70,.1,.10]
};
const result=JSON.parse(fs.readFileSync(new URL('face-fits.js',web),'utf8').split('=',2)[1].trim().slice(0,-1)),N=32;
const binds=JSON.parse(fs.readFileSync(new URL('face-bind.js',web),'utf8').split('=',2)[1].trim().slice(0,-1));
for(const [type,[cy,w,h,cx=0]] of Object.entries(boxes)){
 if(!['michelle','robot','snowbuddy','forgekid','chibigirl','claychibi','biscuit'].includes(type))continue;
 const c=STYLES[type]?buildRig(type):await buildGltf(type);c.group.updateMatrixWorld(true);
 const head=c.joints.Head,inv=head.matrixWorld.clone().invert(),z=new Array((N+1)**2).fill(-Infinity),hide=[];
 binds[type].local=inv.clone().multiply(new T.Matrix4().makeTranslation(cx,cy,0).scale(new T.Vector3(w,h,w))).toArray();
 let number=0;
 c.group.traverse(m=>{
  if(!m.isMesh||m.userData.isDot||!m.geometry?.attributes?.position)return;
  const id=number++,color=m.material.color?.getHexString();
  if(type==='robot'&&m.material.name==='Black'||type==='biscuit'&&id===5||type==='forgekid'&&id===25||m===c.faceMesh||/^Phosphor/.test(m.name)||type==='forgekid'&&['ffffff','1b1b2a','8e2b2b'].includes(color)||type==='snowbuddy'&&['101116','f0443e'].includes(color)){
   hide.push(id);return
  }
  if(c.faceMesh&&!/Head/.test(m.name)||type==='pico'&&!/Glass/.test(m.name)||c.rig&&m.parent!==head||type==='forgekid'&&color!=='f2c9a0')return;
  if(m.isSkinnedMesh)m.skeleton.update();
  const g=m.geometry,V=[],p=new T.Vector3();
  for(let i=0;i<g.attributes.position.count;i++){
    m.getVertexPosition(i,p).applyMatrix4(m.matrixWorld);
    V.push([(1+(p.x-cx)/w)*N/2,(1+(p.y-cy)/h)*N/2,p.z]);
  }
  const ix=g.index?.array||V.map((_,i)=>i);
  for(let i=0;i<ix.length;i+=3){
   const [a,b,d]=[V[ix[i]],V[ix[i+1]],V[ix[i+2]]];
   const x=b[0]-a[0],y=b[1]-a[1],r=d[0]-a[0],s=d[1]-a[1],D=x*s-r*y;
   if(Math.abs(D)<1e-10)continue;
   for(let u=Math.max(0,Math.ceil(Math.min(a[0],b[0],d[0])));u<=Math.min(N,Math.max(a[0],b[0],d[0]));u++)
   for(let v=Math.max(0,Math.ceil(Math.min(a[1],b[1],d[1])));v<=Math.min(N,Math.max(a[1],b[1],d[1]));v++){
    const B=((u-a[0])*s-(v-a[1])*r)/D,C=((v-a[1])*x-(u-a[0])*y)/D;
    if(B<0||C<0||B+C>1)continue;
    const k=u+v*(N+1);z[k]=Math.max(z[k],a[2]+B*(b[2]-a[2])+C*(d[2]-a[2]));
   }
  }
 });
 if(type==='biscuit'||type==='chibigirl'||type==='claychibi'){
  const [r,a,b,y0]=type==='biscuit'?[.273,.278,.274,1.476]:type==='chibigirl'?[.317,.328,.317,1.654]:[.329,.339,.347,1.399];
  for(let i=0;i<z.length;i++){
   const x=(i%33/16-1)*w,y=cy+(Math.floor(i/33)/16-1)*h;
   z[i]=r*Math.sqrt(Math.max(.005,1-(x/a)**2-((y-y0)/b)**2))
  }
 }
 const mid=z[544],missing=z.filter(x=>!isFinite(x)).length;
 console.log(type,missing,mid.toFixed(3),Math.max(...z).toFixed(3),hide);
 if(!Number.isFinite(mid))throw Error(type);
 if(false)for(let i=0;i<z.length;i++){
  const x=(i%33/16-1)*w,y=(Math.floor(i/33)/16-1)*h;
  z[i]=Math.max(z[i],.274*Math.sqrt(Math.max(.01,1-(x/.277)**2-(y/.274)**2)));
 }
 for(let i=0;i<z.length;i++)if(!isFinite(z[i]))z[i]=mid-w*.66;
 // Extend by a small fraction of the patch width to cover sampling error.
 const depth=z.map((d,i)=>Math.max(d,...[-1,1,33,-33].map(k=>(z[i+k]??d)-w*.06))+w*.014);
 const min=Math.min(...depth),step=(Math.max(...depth)-min)/255||1;
 const matrix=inv.multiply(new T.Matrix4().makeTranslation(cx,cy,min)).scale(new T.Vector3(w,h,step));
 result[type]={matrix:matrix.toArray(),map:Buffer.from(depth.map(d=>Math.round((d-min)/step))).toString('base64'),hide};
}
fs.writeFileSync(new URL('face-fits.js',web),'export const fits='+JSON.stringify(result)+';\n');

fs.writeFileSync(new URL('face-bind.js',web),'export const binds='+JSON.stringify(binds)+';\n');
