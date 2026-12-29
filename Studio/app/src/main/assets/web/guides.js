// World-space measurements. Nothing in this module writes a joint transform.
import {Vector3 as V, MathUtils} from 'three';
const sides=['L','R'],middle=(a,b)=>a&&b?a.clone().lerp(b,.5):a||b;
const trunk=['Hips','Spine','Chest','UpperChest','Neck','Head'];
const arms=['Shoulder','UpperArm','Forearm','Hand'],legs=['Thigh','Shin','Foot','Toes'];
const names=[...trunk,...sides.flatMap(s=>[...arms,...legs].map(k=>k+s))];
function joints(c){
 const j=c.joints,r={};
 for(const k of names){
  const b=k==='Hips'?j.Hips||j.Body||j.Root:j[k];
  if(b)r[k]=b;
 }
 return r
}
function positions(b){
 const r={};for(const k in b)r[k]=new V().setFromMatrixPosition(b[k].matrixWorld);
 return r
}
const length=(...pts)=>pts.filter(Boolean).reduce((a,v,i,l)=>a+(i?v.distanceTo(l[i-1]):0),0);
const rest=new WeakMap();
function headCenter(c,b,p,ref){
 const fit=c.faceMesh?.userData.scalp;
 if(fit)return new V(...fit.slice(0,3)).applyMatrix4(b.Head.matrixWorld);
 const axis=p.Head.clone().sub(p.Neck||p.Hips).normalize();
 return p.Head.clone().addScaledVector(axis,ref.height*.055*(c.size||1))
}
export function calibrate(c){
 c.group.updateMatrixWorld(true);
 const b=joints(c),p=positions(b);
 if(!p.Hips||!p.Head)return;
 const leg=length(p.ThighL,p.ShinL,p.FootL);
 const height=Math.max(.1,length(...trunk.map(k=>p[k]))+leg);
 const soles=sides.map(s=>MathUtils.clamp((p['Foot'+s]?.y||0)-c.group.position.y,.012*height,.16*height));
 const reach=length(p.UpperArmL,p.ForearmL,p.HandL);
 const forward={};
 for(const s of sides){
  const foot=b['Foot'+s];
  if(foot)forward[s]=new V(0,0,1).transformDirection(foot.matrixWorld.clone().invert());
 }
 rest.set(c,{height,soles,reach,leg,forward,torso:length(...trunk.map(k=>p[k]))})
}
const cross=(a,b,p)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
export function hull(all){
 const row=points=>{
  const a=[];
  for(const v of points){
   while(a.length>1&&cross(a.at(-2),a.at(-1),v)<=1e-10)a.pop();
   a.push(v)
  }
  return a.slice(0,-1)
 };
 const list=all.slice().sort((a,b)=>a.x-b.x||a.z-b.z);
 return [...row(list),...row(list.reverse())]
}
export const inside=(poly,p)=>poly.length>=3&&poly.every((a,i)=>cross(a,poly[(i+1)%poly.length],p)>=-1e-8);
export function balance(p,b,ref,scale,headMass){
 const center=new V();let mass=0;
 function segment(a,z,w,t=.45){
  if(!a||!z)return;
  center.addScaledVector(a.clone().lerp(z,t),w);mass+=w;
 }
 const pelvis=middle(p.ThighL,p.ThighR)||p.Hips,top=middle(p.UpperArmL,p.UpperArmR)||p.Neck||p.Head;
 segment(pelvis,top,48,.54);segment(p.Crown||p.Head,p.Crown||p.Head,headMass);
 const pts=[],height=ref.height*scale,feet=[];
 for(const [i,s] of sides.entries()){
  const arm=p['UpperArm'+s],el=p['Forearm'+s],hand=p['Hand'+s];
  const hip=p['Thigh'+s],knee=p['Shin'+s],foot=p['Foot'+s],toe=p['Toes'+s];
  segment(arm,el,2.8);segment(el,hand,1.7);segment(hand,hand,.6);
  segment(hip,knee,10);segment(knee,foot,4.7);segment(foot,toe||foot,1.5);
  if(!foot)continue;
  const f=toe?toe.clone().sub(foot):ref.forward[s].clone().transformDirection(b['Foot'+s].matrixWorld);
  f.y=0;if(f.lengthSq()<1e-8)f.set(0,0,1);f.normalize();
  const w=new V(f.z,0,-f.x);
  const heel=foot.y<=ref.soles[i]*scale+.025*height;
  const fore=toe?toe.y<=height*.065:heel;
  if(!heel&&!fore)continue;
  feet.push(s);
  for(const k of [-1,1]){
   const a=foot.clone().setY(0).addScaledVector(w,k*height*.031);
   const t=toe?toe.clone().setY(0).addScaledVector(w,k*height*.031):a.clone().addScaledVector(f,height*.075);
   if(heel)pts.push(a.clone().addScaledVector(f,-.036*height),a);
   if(fore)pts.push(t,t.clone().addScaledVector(f,height*.032));
  }
 }
 center.divideScalar(mass||1);
 const polygon=hull(pts),ground=center.clone().setY(0);
 return {center,ground,polygon,feet,stable:inside(polygon,ground)}
}
export const sets=[
 ['Pose',[['line','Line of action'],['sil','Silhouette'],['pelvis','Pelvis tilt'],['shoulder','Shoulder tilt'],['counter','Counterpose'],['weight','Contrapposto'],['twist','Counter-rotation'],['stretch','Squash & stretch'],['reach','Exaggeration']]],
 ['Balance · estimated',[['mass','Center of mass'],['drop','Gravity projection'],['support','Support polygon'],['balance','Balance']]],
 ['Motion · play an action',[['arc','Motion arc'],['anticipate','Anticipation'],['over','Overshoot'],['follow','Follow-through'],['timing','Timing'],['spacing','Spacing'],['ease','Easing']]]
];
const motionKeys=sets[2][1].map(x=>x[0]);
// Measure reversals against the largest displacement in the current stroke.
// A loop with coincident endpoints has no unique target for overshoot.
export function analyse(path){
 const start=path[0],last=path.at(-1);
 if(path.length<3)return {};
 let peak=1;
 const speed=i=>path[i].p.distanceTo(path[i-1].p)/Math.max(.001,path[i].t-path[i-1].t);
 for(let i=2;i<path.length;i++)if(speed(i)>speed(peak))peak=i;
 const axis=path[peak].p.clone().sub(path[peak-1].p).normalize();
 const d=v=>v.p.clone().sub(start.p).dot(axis);
 let pre=start,over=last;
 for(let i=0;i<peak;i++)if(d(path[i])<d(pre))pre=path[i];
 for(let i=peak;i<path.length;i++)if(d(path[i])>d(over))over=path[i];
 let follow=0;
 for(let i=peak+1;i<path.length;i++){
  const dist=path[i].p.distanceTo(path[i-1].p);
  if(path[i].base.distanceTo(path[i-1].base)<dist*.22)follow+=dist;
 }
 return {pre,over,anticipation:-d(pre),overshoot:d(last)>0?d(over)-d(last):0,follow,speed:speed(path.length-1),previous:speed(path.length-2)}
}
export function createGuides(stage,camera){
 const canvas=document.createElement('canvas');canvas.id='guide-layer';
 stage.firstChild.after(canvas);
 const ctx=canvas.getContext('2d'),on=new Set();
 let hits=[],history=[],owner,clip,prev,tracked,enabled=false;
 const api={on,live:false,track:'HandR',headMass:8,canvas,
  get enabled(){return enabled},set enabled(v){enabled=v;if(!v)history=[]},
  pick(x,y){return hits.map(h=>({...h,d:Math.hypot(h.x-x,h.y-y)})).sort((a,b)=>a.d-b.d).find(h=>h.d<=17)?.bone},
  draw,reset(){history=[];prev=null;on.clear();enabled=false},get samples(){return history.length}};
 function draw(c,m,joint){
  hits=[];
  const active=c&&c.group.visible&&(api.live||enabled&&on.size);
  canvas.hidden=!active;
  if(!active){prev=null;return}
  const W=stage.clientWidth,H=stage.clientHeight,dpr=Math.min(2,devicePixelRatio);
  if(!W||!H)return;
  if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){
   canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr)
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
  const b=joints(c),p=positions(b),ref=rest.get(c);
  if(!ref||!p.Head||!p.Hips)return;
  p.Crown=headCenter(c,b,p,ref);
  const visible=k=>enabled&&on.has(k);
  const xy=v=>{const q=v.clone().project(camera);return {x:(1+q.x)*W/2,y:(1-q.y)*H/2,z:q.z}};
  const gold='#ffbb33',mint='#40ffce',red='#ff6269',blue='#60baff',ink='#122438',tags=[];
  function line(points,color,width=2,dash=false){
   const vs=points.filter(Boolean).map(xy);if(vs.length<2||vs.some(v=>Math.abs(v.z)>1))return;
   ctx.beginPath();vs.forEach(({x,y})=>ctx.lineTo(x,y));
   ctx.setLineDash(dash?[5,4]:[]);ctx.lineJoin=ctx.lineCap='round';
   ctx.strokeStyle=ink;ctx.lineWidth=width+2;ctx.stroke();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.setLineDash([])
  }
  function dot(v,color,r=4,bone){
   const {x,y,z}=xy(v);if(Math.abs(z)>1)return;
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=1.6;ctx.stroke();
   if(bone)hits.push({x,y,bone})
  }
  if(api.live){
   const head=xy(p.Crown),edge=xy(p.Crown.clone().addScaledVector(new V(1,0,0).applyQuaternion(camera.quaternion),ref.height*(c.size||1)*.07));
   if(Math.abs(head.z)<=1){
    ctx.beginPath();ctx.arc(head.x,head.y,Math.hypot(edge.x-head.x,edge.y-head.y),0,Math.PI*2);
    ctx.strokeStyle=ink;ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle=mint;ctx.lineWidth=2;ctx.stroke()
   }
   line([...trunk.map(k=>p[k]),p.Crown],mint,4);
   for(const s of sides){
    const col=s==='L'?red:blue;
    line([p.UpperChest||p.Chest||p.Neck||p.Hips,...arms.map(k=>p[k+s])],col,4);
    line([p.Hips,...legs.map(k=>p[k+s])],col,4)
   }
   for(const k in b)dot(p[k],b[k]===joint?gold:k.endsWith('L')?red:k.endsWith('R')?blue:mint,b[k]===joint?9:6,b[k]);
  }
  if(!enabled){prev=null;return}
  const scale=c.group.scale.y,unit=ref.height*(c.size||1),pct=v=>Math.round(100*v)+'%';
  const hip=middle(p.ThighL,p.ThighR)||p.Hips,thorax=middle(p.UpperArmL,p.UpperArmR)||p.Chest;
  const bal=balance(p,b,ref,scale,api.headMass);
  const foot=bal.feet.length===1?p['Foot'+bal.feet[0]]:middle(p.FootL,p.FootR);
  if(visible('line')){
   const pts=[foot,hip,p.Spine,thorax,p.Crown].filter((v,i,a)=>v&&(!i||!a[i-1]||v.distanceTo(a[i-1])>.001));
   line(pts,gold,3);dot(p.Crown,gold)
  }
  if(visible('mass'))dot(bal.center,gold,7);
  if(visible('drop')){line([bal.center,bal.ground],gold,2,true);dot(bal.ground,gold,5)}
  if(visible('support')&&bal.polygon.length)line([...bal.polygon,bal.polygon[0]],mint,3);
  if(visible('balance')){
   tags.push(!p.FootL?'No mapped feet':!bal.feet.length?'Feet off floor':(bal.stable?'Inside':'Outside')+' · '+bal.feet.join(' + '));
   if(bal.feet.length){line([foot.clone().setY(0),bal.ground],bal.stable?mint:red,3);dot(bal.ground,bal.stable?mint:red)}
  }
  const tilt=(key,kind,color)=>{
   const l=p[key+'L'],r=p[key+'R'];if(!l||!r)return;
   const d=l.clone().sub(r);
   if(visible(kind)||visible('counter'))line([r.clone().addScaledVector(d,-.28),l.clone().addScaledVector(d,.28)],color,3);
   const angle=Math.round(Math.atan2(d.y,Math.hypot(d.x,d.z))*180/Math.PI);
   if(visible(kind))tags.push((kind==='pelvis'?'Hips ':'Shoulders ')+angle+'°');
   return {d,angle}
  };
  const low=tilt('Thigh','pelvis',gold),high=tilt('UpperArm','shoulder',mint);
  if(low&&high){
   if(visible('counter'))tags.push(low.angle*high.angle<0?'Opposed tilt':low.angle*high.angle===0?'Level axis':'Parallel tilt');
   if(visible('weight')&&p.FootL&&p.FootR){
    const axis=p.FootL.clone().sub(p.FootR).setY(0);
    const load=MathUtils.clamp(bal.ground.clone().sub(p.FootR).dot(axis)/Math.max(1e-7,axis.lengthSq()),0,1);
    const side=bal.feet.length===1?bal.feet[0]:load>.55?'L':load<.45?'R':null;
    if(side&&bal.feet.length){
      line([p['Foot'+side],p['Thigh'+side],p['UpperArm'+(side==='L'?'R':'L')]],gold,2,true);
      tags.push(side+' support · '+(low.angle*high.angle<0?'opposed':'check tilt'))
    }else tags.push(bal.feet.length?'Centered stance':'Feet off floor')
   }
   if(visible('twist')){
    const a=low.d.setY(0).normalize(),b=high.d.setY(0).normalize();
    for(const [v,q,col] of [[hip,a,gold],[thorax,b,mint]])line([v,v.clone().addScaledVector(new V(-q.z,0,q.x),unit*.23)],col,3,true);
    tags.push('Twist '+Math.round(Math.atan2(a.z*b.x-a.x*b.z,a.dot(b))*180/Math.PI)+'°')
   }
  }
  if(visible('stretch')){
   const ratio=length(...trunk.map(k=>p[k]))/(ref.torso*(c.size||1)||1);
   tags.push('Spine '+pct(ratio)+' · width '+pct(c.group.scale.x/(c.size||1)));
   line([hip,hip.clone().add(new V(0,ref.torso*(c.size||1),0))],blue,2,true)
  }
  if(visible('reach')&&ref.reach){
   let amount=0;
   for(const s of sides){
    const a=p['UpperArm'+s],h=p['Hand'+s];if(!a||!h)continue;
    line([a,h],gold,2,true);amount=Math.max(amount,h.distanceTo(a)/(ref.reach*(c.size||1)))
   }
   tags.push('Reach '+pct(amount))
  }
  if(motionKeys.some(visible)){
   const tracking=p[api.track]||p.Head;
   const t=m?m.t*m.clip.duration:performance.now()/1000;
   const pt={t,p:tracking,base:thorax||hip};
   if(c!==owner||clip!==m?.clip||tracked!==api.track||!prev||t<prev.t||(!m&&t-prev.t>.4)){
    history=[pt];owner=c;clip=m?.clip;tracked=api.track;
   }else{
    const dt=Math.max(1/24,(m?.clip.duration||0)/180);
    while(history.at(-1).t+dt<=t){
     const next=history.at(-1).t+dt,f=(next-prev.t)/(t-prev.t);
     history.push({t:next,p:prev.p.clone().lerp(pt.p,f),base:prev.base.clone().lerp(pt.base,f)});
     if(history.length>182)history.shift()
    }
   }
   prev=pt;
   const trail=history.map(v=>v.p),a=analyse(history);
   if(visible('arc'))line([...trail,tracking],mint,2);
   if(visible('spacing'))trail.forEach((v,i)=>dot(v,i%6?mint:gold,i%6?2:4));
   if(visible('timing'))tags.push((m?t:t-history[0].t).toFixed(2)+' s'+(m?' / '+m.clip.duration.toFixed(2)+' s':''));
   if(visible('ease')&&a.speed!=null)tags.push((a.speed>a.previous+.01?'Faster':a.speed<a.previous-.01?'Slower':'Steady')+' · '+(a.speed/unit).toFixed(2)+' heights/s');
   for(const [key,label,value,v,col] of [['anticipate','Wind-up',a.anticipation,a.pre,gold],['over','Overshoot',a.overshoot,a.over,red],['follow','Carry',a.follow,null,mint]]){
    if(!visible(key)||value==null)continue;
    tags.push(label+' '+pct(value/unit));if(value>.005*unit&&v)dot(v.p,col,6);
   }
  }else prev=null;
  ctx.font='600 12px system-ui';let y=H-12,x=9;
  for(const tag of tags){
   const width=ctx.measureText(tag).width+14;
   if(x+width>W-8){x=9;y-=24}
   ctx.fillStyle='#122438ed';ctx.fillRect(x,y-15,width,21);ctx.fillStyle='#edfff9';ctx.fillText(tag,x+7,y);x+=width+4
  }
 }
 return api
}
