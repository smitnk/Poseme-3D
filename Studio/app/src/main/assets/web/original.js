import * as T from 'three';
import {islands} from './face-islands.js';
import {channels} from './face-art.js';
import {bank,blank} from './face-bank.js';
const clamp=(v,a=-1,b=1)=>Math.min(b,Math.max(a,v));
const authored=['Neutral','Happy','Angry','Sad','Surprised','Wink','Laugh','Thinking','Shock'];
const sig=v=>Object.keys(blank()).filter(k=>k!=='i').map(k=>v[k]).join(',');
const match=new Map(bank.filter(p=>authored.includes(p.name)).map(p=>[sig(p.v),p.name]));
const alias={Worried:"Frown",Laugh:'Laughing',Thinking:'Confused',Shock:'Surprised'};
const eye=['Neutral','Surprised','Lid','Blink','Angry','Sad','Shock','Surprised','Blink','Happy','Lid','Thinking','Shock','Happy','Blink','Sad','Thinking','Lid','Surprised'];
const lip=['Neutral','Smile','Happy','Laugh','Surprised','Sad','Worried','Angry','Shock','Thinking','Frown','Surprised','Happy','Happy','Angry','Smile','Neutral','MouthOpen','Shock','Laugh','Frown','Angry','Shock','Happy','Thinking','Neutral','MouthOpen','Angry','Sad','Smile','Surprised','Laugh'];
// Use the asset's deltas, including its own iris, tongue, smile and lid topology.
// Blend each island independently, retaining the original bind positions and UVs.
function authoredShape(c,part,v,dst){
 const {src}=part,dict=part.mesh.morphTargetDictionary,morph=src.morphAttributes.position;
 const six=dict.Laughing!=null,exact=match.get(sig(v)),g=clamp(v.i/100,0,1.45),d=channels(v);
 const ref=bank[v.sourcePreset],base=ref&&authored.includes(ref.name)?ref:null;
 const original=src.attributes.position.array;
 dst.set(original);
 let start=0;
 for(const [count,kind,key] of islands[c.type]){
  const end=start+count*3,side=key==='l'?'.L':'.R',s=key==='l'?1:-1;
  const get=k=>dict[k]??dict[k+side]??dict[alias[k]]??dict[alias[k]+side]??dict.Neutral;
  const weights=new Map();
  function put(k,x){const id=get(k);weights.set(id,(weights.get(id)||0)+x)}
  const anchor=base&&(kind==='mouth'?base.v.m===v.m:base.v[key]===v[key])?base:null;
  const name=exact||anchor?.name||(kind==='mouth'?lip[v.m]:eye[v[key]]);
  let amount=1;
  if(!exact&&!anchor){
   if(kind==='mouth')amount=clamp((.86+.09*(v.m%3))*v.open/100,0,1.03);
   else amount=clamp(.98-v[key+'o']/500,0,1);
   if([3,8,14].includes(v[key])&&kind!=='mouth')amount=1;
  }
  if(!exact&&!anchor&&kind==='mark')amount=0;
  if(name==='Wink'&&six){
   put(kind==='mouth'?'Happy':key==='l'?'Blink':'Neutral',amount);
  }else put(name,amount);
  put('Neutral',1-amount);
  if(six&&name==='Shock'){
   if(kind==='pupil')put('PupilSmall',.67);
   if(kind==='brow')put('BrowUp',.22);
   if(kind==='mouth')put('MouthOpen',.23);
  }
  if(!exact&&kind!=='mouth'&&kind!=='mark'){
   const open=v[key+'o']/100,blink=clamp(1-open,0,1);
   if(blink){for(const [k,w] of weights)weights.set(k,w*(1-blink));put('Blink',blink)}
   const dx=clamp((v.x+v[key+'x']-(anchor?.v.x||0))/100),dy=clamp((v.y+v[key+'y']-(anchor?.v.y||0))/100);
   const gaze=(1-blink)*([3,8,14].includes(v[key])?0:.79);
   put(s*dx>0?'PupilOut':'PupilIn',Math.abs(dx)*gaze);
   put(six?(dy>0?'LookDown':'LookUp'):(dy>0?'PupilDown':'PupilUp'),Math.abs(dy)*gaze);
   const brow=v[key+'b']-(anchor?.v[key+'b']||0);if(kind==='brow')put(brow>=0?'BrowUp':'BrowDown',Math.abs(brow)/100);
   if(open>1)put(six?'EyeWide':'Surprised',(open-1)*.32);
  }
  // An intensity of zero always means the artist's neutral.
  for(const [id,w] of weights)weights.set(id,w*Math.min(1,g));
  put('Neutral',1-Math.min(1,g));
  for(const [id,w] of weights){
   if(!w)continue;
   const delta=morph[id].array;
   for(let i=start;i<end;i++)dst[i]+=delta[i]*w
  }
  if((!exact||g>1)&&g>0&&kind!=='mark'){
   const prior=anchor?channels({...anchor.v,i:v.i}):null;
   const diff=k=>d[k]-(prior?.[k]||0);
   let x=0,y=0,w=1e-7;
   for(let i=start;i<end;i+=3){x+=dst[i];y+=dst[i+1];w=Math.max(w,Math.abs(dst[i]))}
   x/=count;y/=count;
   for(let i=start;i<end;i+=3){
    const u=dst[i]-x,h=dst[i+1]-y;
    if(kind==='mouth'){
     const a=clamp(diff('Width')*.09+(v.wide-100)*.002*g+Math.max(0,g-1)*.15,-.23,.18);
     dst[i]+=u*a;
     dst[i+1]+=u*(diff('Skew')*.34+diff('Smile')*(u/w)*.11)+w*diff("Quiver")*Math.cos(6*u/w)+h*clamp((v.open-100)*.003*g,-.32,.15);
     dst[i+2]-=a*u*u/(w*2.5);
    }else if(kind==='brow'){
     dst[i+1]+=u*s*diff('Tilt'+side)*.44;
    }else{
     const size=kind==='pupil'?clamp((v.p-(anchor?.v.p??100))*.005*g,-.42,.25):0;
     dst[i]+=u*size;dst[i+1]+=h*size+u*s*diff('Slant'+side)*.09;
    }
   }
  }
  start=end
 }
}
// Sculpted faces and printed features retain the source mesh, material and
// UV layout. Move only their own vertices near the existing feature centres.
function sculpt(c,p,v,out){
 const {src,points}=p;out.set(src.attributes.position.array);
 if(match.get(sig(v))==='Neutral')return;
 const d=channels(v),g=Math.min(1.4,v.i/100),q=new T.Vector3();
 for(let i=0;i<points.length;i+=6){
  const index=points[i],x=points[i+1],y=points[i+2],side=x>=0?'.L':'.R';
  const u=points[i+3],e=points[i+4],m=points[i+5],sign=Math.sign(x);
  const dx=e*(d['GazeX'+side]*.14+d['Width'+side]*u*.1)+m*(d.Width+.43)*x*.25;
  let dy=e*((y-p.ey)*d['Lid'+side]*.85+u*sign*d['Slant'+side]*.45+d['GazeY'+side]*.1+
   (y>p.ey+.14?d['Brow'+side]*.09+d['Tilt'+side]*sign*u*.4:0))
   +m*((y-p.my)*(d.Jaw+.88)*.36+(x*x*2.6-.35)*(d.Smile-.03)+x*d.Skew+d.Quiver*Math.cos(10*x));
  if(c.type==='pico'&&p.mesh.name.endsWith('Mouth')){
   // The original dim-pixel mouth is a short, downturned arch.
   dy=(x*x*7-.24)*clamp(d.Smile-.03,-.18,.22)+x*d.Skew;
  }
  const z=c.type==='pico'?0:-(x*dx+y*dy)*.48;
  q.set(dx,dy,z).applyMatrix3(p.basis);
  if(g){out[index]+=q.x;out[index+1]+=q.y;out[index+2]+=q.z}
 }
}
function part(mesh){
 const src=mesh.geometry,geometry=new T.BufferGeometry();
 for(const [key,a] of Object.entries(src.attributes))geometry.setAttribute(key,key==='position'?a.clone().setUsage(T.DynamicDrawUsage):a);
 geometry.setIndex(src.index);geometry.groups=src.groups.slice();
 return {src,geometry,mesh,buf:new Float32Array(src.attributes.position.array.length)}
}
const profile={
 biscuit:[.48,.38,-.38],pico:[.55,.15,-.51],forgekid:[.49,.12,-.65],snowbuddy:[.58,.23,-.42],
 roundbuddy:[.32,.13,-.53],claychibi:[.41,.22,-.5],chibigirl:[.39,.25,-.4],
 gorilla:[.35,-.02,-.44],michelle:[.43,.05,-.47],robot:[.5,.09,-.48]
};
export function originals(c,rig,list){
 if(c.faceMesh&&islands[c.type]){
  const p=part(c.faceMesh);
  if(islands[c.type].reduce((n,v)=>n+v[0],0)+68!==p.src.attributes.position.count)throw Error('Face topology changed');
  const ranges=[];let offset=0;
  for(const [count,kind] of islands[c.type]){
   if(kind==='mouth')ranges.push([offset,offset+3*count]);
   offset+=3*count;
  }
  ranges.push([offset,p.buf.length]); // authored dental and tongue vertices
  p.mouth=ranges;
  return [p]
 }
 if(!profile[c.type]||!list.length)return null;
 const [cx,ey,my]=profile[c.type],parts=[];
 c.group.updateMatrixWorld(true);
 const ref=c.joints.Head.matrixWorld.clone().multiply(rig.local);
 for(const mesh of list){
  if(c.type==='pico'&&!/^Phosphor/.test(mesh.name))continue;
  if(c.type==='robot'&&!/^Head/.test(mesh.name))continue;
  if(c.type==='biscuit'&&!/^0[1-6]/.test(mesh.material.name))continue;
  const mat=ref.clone().invert().multiply(mesh.matrixWorld),pts=[],a=mesh.geometry.attributes.position,q=new T.Vector3();
  if(c.type==='michelle')mat.makeScale(12.5,12.5,12.5).setPosition(0,-18,0);
  for(let i=0;i<a.count;i++){
   q.fromBufferAttribute(a,i).applyMatrix4(mat);
   const {x,y,z}=q;
   if(z<.24||Math.abs(x)>1||Math.abs(y)>1.2)continue;
   if(c.type==='michelle'&&((i>=9238&&i<=9266)||(i>=9305&&i<=9948)||(i>=11957&&i<=12616)))continue;
   const u=x-Math.sign(x)*cx;
   const e=1-T.MathUtils.smoothstep(Math.hypot(u/.45,(y-ey)/.53),.52,1);
   const m=1-T.MathUtils.smoothstep(Math.hypot(x/.8,(y-my)/.49),.56,1);
   if(e||m)pts.push(i*3,x,y,u,e,m)
  }
  if(pts.length)parts.push({...part(mesh),points:new Float32Array(pts),ey,my,basis:new T.Matrix3().setFromMatrix4(mat.invert())})
 }
 return parts.length?parts:null
}
export function deform(c,p,v,out){
 if(c.faceMesh){
  const a=p.src.attributes.position.array,targets=p.src.morphAttributes.position;
  if(v.nativeBase){
   out.set(a);
   v.nativeBase.forEach((w,i)=>{if(w)for(let k=0;k<a.length;k++)out[k]+=w*targets[i].array[k]})
  }else authoredShape(c,p,v,out);
  if(v.speech){
   const target=targets[p.mesh.morphTargetDictionary['Speech_'+v.speech]];
   if(target){
    const mix=(v.amount??100)/100;
    for(const [start,end] of p.mouth)for(let i=start;i<end;i++)out[i]+=(a[i]+target.array[i]-out[i])*mix
   }
  }
 }else{
  sculpt(c,p,v,out);
  if(v.speech)sculptSpeech(c,p,v,out);
 }
 return out
}
export function drive(c,s,a,b,t,from){
 for(const p of s.parts){
  const pos=p.geometry.attributes.position,out=pos.array;
  if(from&&t<1)out.set(from.get(p));else deform(c,p,t===1?b:a,out);
  if(t>0&&t<1){
   deform(c,p,b,p.buf);
   for(let i=0;i<out.length;i++)out[i]+=(p.buf[i]-out[i])*t
  }
  pos.needsUpdate=true;p.mesh.geometry=p.geometry;
 }
 s.active=true
}

const articulation={A:[1,1,.05],E:[1.04,.63,.19],I:[1,.39,0],O:[.54,1,.04],U:[.42,.67,0],L:[.86,.8,.55],FV:[.8,.23,0],BMP:[.86,.066,0],QW:[.49,.55,.05],R:[.71,.55,.16],TH:[.86,.59,.31],CH:[.65,.34,0],CD:[.94,.33,.17],AW:[.79,1.08,.07],H:[.75,.73,0]};
function sculptSpeech(c,p,v,out){
 const [width,height,tongue]=articulation[v.speech],mix=(v.amount??100)/100;
 const a=p.src.attributes.position.array;
 if(c.type==='biscuit'){
  for(let i=0;i<a.length;i+=3){
   const x=a[i],y=a[i+1],z=a[i+2];
   if(z<.12||y<1.21||y>1.422||Math.abs(x)>.18)continue;
   const w=mix*(1-T.MathUtils.smoothstep(Math.abs(x),.1,.18))*(1-T.MathUtils.smoothstep(Math.abs(y-1.331),.05,.09));
   const X=x*width,Y=1.331+(y-1.331)*height+.016*(1-height)+(p.mesh.material.name.startsWith('06')?.057*tongue:0);
   const dome=(u,h)=>Math.sqrt(Math.max(.001,.265**2-u*u-(h-1.434)**2));
   out[i]+=(X-out[i])*w;out[i+1]+=(Y-out[i+1])*w;out[i+2]+=(z+dome(X,Y)-dome(x,y)-out[i+2])*w
  }
  return
 }
 if(c.type==='pico'){
  if(!p.mesh.name.endsWith('Mouth'))return;
  const neutral=p.src.morphAttributes.position[p.mesh.morphTargetDictionary.Neutral].array;
  for(let i=0;i<a.length;i+=3){
   const u=a[i]-.0079;
   out[i]+=(.0079+u*width-out[i])*mix;
   out[i+1]+=(a[i+1]+neutral[i+1]*(1-height)-height*.024+u*width*tongue-out[i+1])*mix
  }
  return
 }
 const q=new T.Vector3();
 for(let j=0;j<p.points.length;j+=6){
  const i=p.points[j],x=p.points[j+1],y=p.points[j+2],m=p.points[j+5];
  if(!m)continue;
  const dx=x*(width-1)*.67,dy=(height-.28)*(.45*(y-p.my)-.09)+.08*tongue;
  q.set(dx,dy,-.5*(dx*x+dy*y)).applyMatrix3(p.basis);
  out[i]+=mix*m*q.x;out[i+1]+=mix*m*q.y;out[i+2]+=mix*m*q.z
 }
}
