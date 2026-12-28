import * as T from 'three';
import {cuts} from './cuts.js';
import {blank} from './face-bank.js';
import {transition,setLook} from './face-surface.js';
import {jointKey} from './adapters.js';
export const sounds=['A','E','I','O','U','L','FV','BMP','QW','R','TH','CH','CD','AW','H'];
const labels=['A / Ah','E / Eh','I / Ee','O / Oh','U / Oo','L','F · V','B · M · P','Q · W','R','TH','CH · J · SH','C · D · G · K · N · S · T · X · Y · Z','Aw','H'];
let cache;
const originalHair=/gathered.*hair|bun|swept.*fringe|ponytail|originalhair/i;
export async function salon(c,loader){
 if(!c.surface)return;
 cache??=loader.loadAsync('hair.glb').catch(e=>{cache=null;throw e});
 const library=(await cache).scene;
 const old=[];
 c.group.traverse(m=>{if(m.isMesh&&originalHair.test(m.name))old.push([m,m.visible])});
 const scalp=c.faceMesh?.userData.scalp;
 const base=c.surface.rig.local.clone();
 if(scalp)base.makeScale(...scalp.slice(3)).setPosition(...scalp.slice(0,3));
 else{
  const factors={soldier:[1.69,1.85,1.92],figure:[1.61,2,1.68],cesium:[1.42,1.68,1.72],pico:[1.49,1.42,1.43],biscuit:[1.35,1.36,1.39],female:[1.37,1.57,1.35],blob:[1.37,1.44,1.29],squarebot:[1.66,1.5,1.68],forgekid:[1.6,1.66,1.62],robot:[1.42,2.45,1.38],michelle:[1.44,1.58,1.66],gorilla:[1.44,1.7,1.58]};
  base.scale(new T.Vector3(...(factors[c.type]||[1.36,1.38,1.39])))
 }
 c.salon={library,base,old}
}
export function style(c,id,color='#563c37',size=1){
 if(!c.salon)return;
 const {library,base,old}=c.salon;
 const src=Number.isInteger(id)&&cuts[id]&&library.getObjectByName('Cut'+String(id).padStart(2,'0'));
 if(c.wig){c.wig.removeFromParent();c.wig.material.dispose();delete c.wig}
 for(const [m,visible] of old)m.visible=!src&&visible;
 delete c.hair;
 if(!src)return;
 const mesh=new T.Mesh(src.geometry,new T.MeshStandardMaterial({roughness:.73}));
 mesh.name='Hairstyle';mesh.castShadow=true;mesh.userData.char=c;
 c.joints.Head.add(mesh);c.wig=mesh;
 c.hair={id,color:'#563c37',size:1};adjust(c,color,size)
}
function adjust(c,color,size){
 if(!c.wig)return;
 if(/^#[a-f0-9]{6}$/i.test(color))c.hair.color=color;
 c.hair.size=Number.isFinite(size)?T.MathUtils.clamp(size,.82,1.34):1;
 c.wig.material.color.set(c.hair.color);
 c.salon.base.decompose(c.wig.position,c.wig.quaternion,c.wig.scale);
 c.wig.scale.multiplyScalar(c.hair.size);c.wig.updateMatrix()
}
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
function range(label,value,min,max,push,apply){
 const box=el('label'),out=el('span'),input=el('input');
 box.style.cssText='display:flex;gap:8px;align-items:center;margin:9px 0';
 input.type='range';input.ariaLabel=label;input.min=min;input.max=max;input.value=value;out.textContent=value+'%';
 input.onpointerdown=push;input.onkeydown=push;input.oninput=()=>{out.textContent=input.value+'%';apply(+input.value)};
 box.append(label,input,out);return box
}
export function hairPanel(c,{push,request,btn,row,redraw}){
 if(!c?.salon)return ['Select a Cast character.'];
 const box=el('div'),items=[row(btn('Original hair',()=>{push();style(c);request();redraw()},!c.hair))];
 if(c.hair){
  const wheel=el('canvas'),ctx=wheel.getContext('2d');wheel.width=wheel.height=120;
  wheel.style.cssText='touch-action:none;width:112px;height:112px;flex:none;border-radius:50%';
  const hsl=new T.Color(c.hair.color).getHSL({},T.SRGBColorSpace);
  for(let i=0;i<360;i++){
   ctx.beginPath();ctx.moveTo(60,60);ctx.arc(60,60,60,i*Math.PI/180,(i+1.4)*Math.PI/180);ctx.fillStyle='hsl('+i+' 100% 50%)';ctx.fill()
  }
  const grad=ctx.createRadialGradient(60,60,0,60,60,60);grad.addColorStop(0,'white');grad.addColorStop(1,'#ffffff00');ctx.fillStyle=grad;ctx.fillRect(0,0,120,120);
  const swatch=el('div');swatch.style.cssText='height:32px;width:84px;border-radius:9px;background:'+c.hair.color;
  function paint(){swatch.style.background='#'+new T.Color().setHSL(hsl.h,hsl.s,hsl.l,T.SRGBColorSpace).getHexString();adjust(c,'#'+new T.Color().setHSL(hsl.h,hsl.s,hsl.l,T.SRGBColorSpace).getHexString(),c.hair.size);request()}
  wheel.onpointerdown=e=>{push();wheel.setPointerCapture(e.pointerId);wheel.onpointermove(e)};
  wheel.onpointermove=e=>{if(!wheel.hasPointerCapture(e.pointerId))return;
   const r=wheel.getBoundingClientRect(),x=e.clientX-r.left-56,y=e.clientY-r.top-56;
   hsl.h=Math.atan2(y,x)/(Math.PI*2);hsl.s=Math.min(1,Math.hypot(x,y)/56);paint()};
  items.push(row(wheel,swatch),range('Lightness',Math.round(hsl.l*100),0,100,push,v=>{hsl.l=v/100;paint()}),range('Fit',Math.round(c.hair.size*100),82,134,push,v=>{adjust(c,c.hair.color,v/100);request()}))
 }
 box.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:6px';
 cuts.forEach((name,id)=>box.append(btn((id+1)+' · '+name,()=>{push();style(c,id,c.hair?.color,c.hair?.size);request();redraw()},c.hair?.id===id)));
 return [...items,box]
}
export function lipPanel(c,{push,request,btn,row,add}){
 if(!c?.surface?.parts)return ['Select a character with an editable original mouth.'];
 const box=el('div'),buttons=[];let amount=c.look?.amount??100;
 function choose(speech,instant=false){
  const v={...(c.look||blank()),speech,amount};
  if(!c.look&&c.faceMesh)v.nativeBase=c.faceMesh.morphTargetInfluences.slice(0,39);
  if(instant){setLook(c,v);request()}else{push();transition(c,v,request)}
  buttons.forEach((b,i)=>b.classList.toggle('on',speech===sounds[i]))
 }
 box.style.cssText='display:flex;gap:6px;flex-wrap:wrap';
 labels.forEach((name,i)=>{const b=btn(name,()=>choose(sounds[i]),c.look?.speech===sounds[i]);box.append(b);buttons.push(b)});
 return [row(...(add?[btn('Add frame',add,true)]:[]),btn('Rest',()=>choose(undefined))),...(c.faceMesh?[]:['Surface motion only. This model has no full speech rig.']),range('Intensity',amount,0,100,push,v=>{amount=v;choose(c.look?.speech,true)}),box]
}
export function exportHair(c,g,accessor){
 if(!c.wig)return;
 const head=g.nodes[g.skins[0].joints.find(j=>jointKey(c.type,g.nodes[j].name)==='Head')];
 if(!head)throw Error('Head binding missing');
 for(const n of g.nodes)if(n.mesh!=null&&originalHair.test(n.name)){delete n.mesh;delete n.skin}
 const geo=c.wig.geometry,attributes={},m=c.wig;
 for(const [k,v] of [['POSITION','position'],['NORMAL','normal']]){
  const a=geo.attributes[v],opt={};
  if(k==='POSITION'){geo.computeBoundingBox();opt.min=geo.boundingBox.min.toArray();opt.max=geo.boundingBox.max.toArray()}
  attributes[k]=accessor(a.array.slice(),'VEC3',a.count,opt)
 }
 const material=g.materials.push({name:cuts[c.hair.id],pbrMetallicRoughness:{baseColorFactor:[...new T.Color(c.hair.color).toArray(),1],metallicFactor:0,roughnessFactor:.73}})-1;
 const indices=accessor(new Uint32Array(geo.index.array),'SCALAR',geo.index.count,{componentType:5125});
 const mesh=g.meshes.push({primitives:[{attributes,material,indices}]})-1;
 (head.children??=[]).push(g.nodes.push({mesh,name:'Hairstyle',translation:m.position.toArray(),rotation:m.quaternion.toArray(),scale:m.scale.toArray(),extras:{hair:c.hair}})-1)
}
