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
const args={wear:(await mod('salon.js')).style,THREE:T,GLTFLoader,...await mod('studio.js'),...await mod('retarget.js'),...await mod('adapters.js'),...await mod('animated-import.js'),...await mod('biscuit-eyes.js'),...await mod('volume.js'),...await mod('characters.js'),...await mod('lib/sdf.js'),SkeletonUtils:await mod('lib/addons/utils/SkeletonUtils.js'),requestRender(){},safeGet(){return JSON.stringify(custom)},cel:false,D2R:Math.PI/180};
const builders=new Function(...Object.keys(args),section('const RIG =','// ---------- skeleton editor')+section('const IK_CHAINS','function dropIkTarget')+section('function charState','function viewState')+';return {buildGltf,buildRig,importModel,MODELS,STYLES,loader,ikChainFor,solveIK,charState,applyCharState,IMPORTS} ')(...Object.values(args));
const {buildGltf,buildRig,importModel,MODELS,STYLES,loader,ikChainFor,solveIK,charState,applyCharState,IMPORTS}=builders;
loader.loadAsync=async path=>loader.parseAsync(await (await fetchModel(path)).arrayBuffer(),'');
const {createPad}=await mod('pose-pad.js');
const pos=b=>b.getWorldPosition(new T.Vector3());
const camera=new T.PerspectiveCamera(45,1,.01,100);camera.position.set(0,1,4);camera.updateMatrixWorld();
const proxy=buildRig('skeleton');
poseRig(proxy,posesFor(proxy).Wave);
const portable=JSON.parse(JSON.stringify(args.skeletonPose(proxy)));
assert(args.validSkeletonPose(portable));
assert(!args.validSkeletonPose({...portable,HandL:[0,0,0,0]}));
async function check(c){
 const j=c.joints;
 assert(c.studio,c.type);
 if(c.type!=='pico')for(const k of ['HandL','HandR','FootL','FootR']){
  const chain=ikChainFor(c,j[k]);assert(chain&&j[k],k+JSON.stringify(c.mapping));
  if(c.retarget)assert(chain.js[1].getWorldPosition(new T.Vector3()).distanceTo(pos(j[k]))>.001,k);
 }
 const set=posesFor(c);
 poseRig(c,set['T-pose']);
 if(c.retarget){
  const dir=pos(j.HandL).sub(pos(j.UpperArmL)).normalize();
  assert(dir.x>.97,c.type+' T-pose '+dir.toArray());
 }
 const old=charState(c);
 if(process.env.ALL){
  for(const [name,pose] of Object.entries(set)){
    poseRig(c,pose);
    assert(Number.isFinite(c.offset)&&Object.values(j).every(b=>Math.abs(1-b.quaternion.length())<1e-5),c.type+' pose '+name);
  }
  applyCharState(c,old);
 }
 if(c.actorFace){
  for(const [i,name] of (await mod('actor-faces.js')).moods.entries()){
   expression(c,name);c.holdFace=true;
   const saved=JSON.parse(JSON.stringify(charState(c)));
   expression(c,'Blink');c.holdFace=false;
   applyCharState(c,saved);
   assert.equal(c.faceMesh.morphTargetInfluences[i],1);
   assert.equal(c.holdFace,true);
   const legacy={...saved};delete legacy.face;delete legacy.holdFace;
   expression(c,'Blink');applyCharState(c,legacy);
   assert.equal(c.faceMesh.morphTargetInfluences[i],1);
  }
  applyCharState(c,old);
  console.log('Scene checks',c.type);
 }
 c.group.position.set(1,.15,-.65);
 c.group.rotation.y=.62;
 const world=c.group.quaternion.clone(),point=c.group.position.clone(),arm=j.UpperArmR.quaternion.clone();
 c.locked=true;assert(!args.applySkeletonPose(c,portable));c.locked=false;
 assert(args.applySkeletonPose(c,portable));
 assert(c.group.position.equals(point)&&c.group.quaternion.equals(world));
 assert(j.UpperArmR.quaternion.angleTo(arm)>.01);
 assert(Number.isFinite(c.offset));
 if(c.retarget)assert(j.UpperArmR.quaternion.angleTo(proxy.joints.UpperArmR.quaternion)<.001||!c.rig);
 applyCharState(c,old);
 poseRig(c,set.Idle);args.mirrorRig(c);applyCharState(c,old);
 for(const name of process.env.ALL?Object.keys(actionsFor(c)):['Hello','Blink twice','Wave'].filter(n=>n in actionsFor(c))){
  const clip=args.facingClip(c,makeClip(c,name));clip.sample(.45);
  assert(validAction(c,clip.data),name);
 }
 poseRig(c,set.Idle);
 const start=charState(c);els.length=0;
 const pad=createPad({c,camera,stage:new Element(),limits:true,ikChainFor,solveIK,snapshot:()=>charState(c),restore:s=>applyCharState(c,s),requestRender(){}});
 pad.draw();
 const picker=els.find(e=>e['aria-label']==='Body part'),wheel=els.find(e=>e.selector==='.pad-wheel');
 for(const k of ['HandL','FootR','@torso']){
  if(!j[k]&&k!=='@torso')continue;
  picker.value=k;picker.onchange();const b=j[k]||j.Spine||j.Body;const q=b.quaternion.clone(),p=pos(b);
  const e={preventDefault(){},pointerId:1,clientX:65,clientY:20};
  wheel.onpointerdown(e);for(let i=1;i<6;i++)pad.tick(performance.now()+i*30);wheel.onpointerup(e);
  assert(q.angleTo(b.quaternion)>.00001||p.distanceTo(pos(b))>.00001,c.type+' '+k+' did not move');
 }
 pad.close();applyCharState(c,start);
 console.log('PASS',c.type,Object.keys(set).length,Object.keys(actionsFor(c)).length);
}
for(const type of [...Object.keys(MODELS),...Object.keys(STYLES),'import:xbot','import:mochi','import:robot']){
 if(process.env.ONLY&&!type.match(process.env.ONLY))continue;
 try{
 if(type.includes(':')){
  const file=MODELS[type.split(':')[1]][1];
  await importModel(new File([fs.readFileSync(new URL(file,web))],file),type);
 }
 await check(STYLES[type]?buildRig(type):await buildGltf(type));
 }catch(e){console.error(type,e.stack.slice(0,430));process.exitCode=1}
}

if(!process.env.ONLY){
 // Character imported with an existing rig but no recognizable names.
 const type='import:special',g=await loader.loadAsync(MODELS.xbot[1]);
 const source=[];
 g.scene.traverse(b=>{if(b.isBone)source.push(b)});
 const map=args.detect(source.map(b=>b.name));
 const rename=new Map(source.map((b,i)=>[b.name,'Bone_'+i]));
 source.forEach(b=>b.name=rename.get(b.name));
 IMPORTS[type]={root:g.scene,label:'Custom'};
 assert(!(await buildGltf(type)).studio);
 custom=Object.fromEntries(Object.entries(map).map(([k,n])=>[k,rename.get(n)]));
 await check(await buildGltf(type));
 custom=null;
 // Mesh-only import follows the existing auto-skin path.
 const scene=new T.Group();
 scene.add(new T.Mesh(new T.BoxGeometry(.6,1.8,.3,8,20,4),new T.MeshStandardMaterial()));
 await importModel(new File([],'Mesh.glb'),'import:mesh',null,null,false,{scene,animations:[]});
 await check(await buildGltf('import:mesh'));
}

// Compare authored nodes and skins to the exact instances used by the editor.
function inspect(scene){
 const nodes=[],bones=[],skins=[];
 scene.traverse(o=>{
  if(o.userData.isDot)return;
  nodes.push(o);
  if(o.isBone)bones.push(o);
  if(o.isSkinnedMesh)skins.push(o);
 });
 return {nodes,bones,skins};
}
if(!process.env.ONLY)for(const name of ['Xbot','CesiumMan','RobotExpressive','Mochi-Fingers','Soldier','RiggedFigure']){
 const file='models/'+name+'.glb',id='import:check'+name;
 await importModel(new File([fs.readFileSync(new URL(file,web))],file),id);
 const original=inspect(IMPORTS[id].root),c=await buildGltf(id),instance=inspect(c.nativeScene);
 assert.equal(instance.nodes.length,original.nodes.length);
 assert.equal(c.dots.length,original.bones.length);
 assert.equal(c.nativeKeys.size,original.bones.length);
 for(const [i,b] of instance.nodes.entries()){
  const a=original.nodes[i];
  assert.notEqual(a,b);
  assert.equal(b.name,a.name);
  assert.equal(instance.nodes.indexOf(b.parent),original.nodes.indexOf(a.parent));
  for(const k of ['position','quaternion','scale'])assert(b[k].equals(a[k]),name+' '+k+' '+b.name);
 }
 for(const b of instance.bones){
  assert.equal(c.sourceJoints[c.nativeKeys.get(b)],b);
  assert.equal(c.dots.filter(d=>d.parent===b&&d.userData.joint===b).length,1);
 }
 for(const [i,m] of instance.skins.entries()){
  const src=original.skins[i];
  assert(m.bindMatrix.equals(src.bindMatrix));
  for(const att of ['skinIndex','skinWeight'])assert.deepEqual(m.geometry.attributes[att].array,src.geometry.attributes[att].array);
  m.skeleton.bones.forEach((b,j)=>{
    assert.equal(b,instance.nodes[original.nodes.indexOf(src.skeleton.bones[j])]);
    assert(m.skeleton.boneInverses[j].equals(src.skeleton.boneInverses[j]));
  });
 }
 const clip=IMPORTS[id].root.animations[0];
 if(clip){
  const motion=args.player(c.nativeScene,clip);
  motion.sample(.1);
  const a=instance.bones.map(b=>b.matrixWorld.clone());
  const weights=()=>instance.skins.flatMap(m=>m.morphTargetInfluences||[]);
  const before=weights();
  motion.sample(.63);
  if(clip.tracks.every(t=>t.name.includes('morphTargetInfluences')))
   assert.notDeepEqual(weights(),before,name+' static face');
  else
  assert(instance.bones.some((b,i)=>!b.matrixWorld.equals(a[i])),name+' static animation');
  motion.stop();
 }
 console.log('ORIGINAL',name,instance.bones.length,'bones',instance.skins.length,'skins',clip?'animated':'static');
}

if(!process.env.ONLY){
 // Partial role detection previously hid everything outside the body filter.
 const g=await loader.loadAsync(MODELS.xbot[1]);
 const {bones}=inspect(g.scene);
 bones.forEach((b,i)=>{
  if(!/Hips|Head|Neck|Hand$|Foot$/.test(b.name))b.name=i%2?'Helper':'';
 });
 const type='import:partial';
 IMPORTS[type]={root:g.scene,label:'Partial mapping'};
 const c=await buildGltf(type);
 assert(c.originalRig&&c.studio);
 assert.equal(c.nativeKeys.size,bones.length);
 assert.equal(new Set(Object.values(c.joints)).size,bones.length);
 assert.equal(c.dots.filter(d=>!d.userData.detail).length,bones.length);
 console.log('Partial mapping retained all',bones.length,'joints including repeated and empty names');
}
