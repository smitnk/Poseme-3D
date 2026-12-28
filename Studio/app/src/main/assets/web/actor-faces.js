// These models each use one textured, skinned expression mesh. The curve
// targets are in-between corrections, never independent UI expressions.
export const moods=['Neutral','Happy','Surprised','Angry','Sad','Wink','Laugh','Thinking','Shock'];
export const updated=type=>['aria','iris','puff','mallow','mochi','mallowFemale','mochiFemale'].includes(type);
export function bindFace(c){
 if(!updated(c.type))return;
 c.group.traverse(o=>{
  if(o.isSkinnedMesh && o.morphTargetInfluences?.length>=39 &&
     moods.every((n,i)=>o.morphTargetDictionary[n]===i))c.faceMesh=o;
 });
 if(!c.faceMesh)throw Error('Missing expression channels for '+c.type);
 c.actorFace=true;
 c.holdFace=false;
 c.expr='Neutral';
}
const aliases={Curious:'Thinking',Focus:'BrowDown',Sleepy:'Lid','Wink L':'Wink','Wink R':'Blink.R',
 Worried:'Sad',Suspicious:'Thinking',Dizzy:'Shock',Proud:'Smile'};
export function actorExpression(c,name,pack){
 const w=c.faceMesh.morphTargetInfluences,d=c.faceMesh.morphTargetDictionary;
 w.fill(0);
 const put=(n,x=1)=>{if(Object.hasOwn(d,n))w[d[n]]=Math.min(1,Math.max(0,x))};
 const key=Object.hasOwn(aliases,name)?aliases[name]:name;
 if(Object.hasOwn(d,key))put(key);
 else if(Object.hasOwn(d,key+'.L')){put(key+'.L');put(key+'.R')}
 else if(pack){
  for(const [i,side] of ['L','R'].entries()){
   put('Blink.'+side,1-pack.lids[i]);
   put((pack.brows[i]>0?'BrowUp.':'BrowDown.')+side,Math.abs(pack.brows[i])/36);
  }
  put(pack.gaze>0?'LookRight':'LookLeft',Math.abs(pack.gaze)/30);
  put(pack.pitch>0?'LookDown':'LookUp',Math.abs(pack.pitch)/30);
  put(pack.smile>0?'Smile':'Frown',Math.abs(pack.smile));
  put('MouthOpen',pack.jaw/30);
 }else put('Neutral');
 c.expr=name||'Neutral';
}
// At 1/8, 1/2 and 7/8 of the authored morph the corrective is
// 7/16, 1 and 7/16. Keep baked samples intact on GLB reimport.
const arcs=[
 ['Curve.Blink.L',['Happy','Laugh','Wink','Blink.L']],
 ['Curve.Blink.R',['Happy','Laugh','Blink.R']],
 ['Curve.Mouth',['Happy','Laugh']],['Curve.Round',['Surprised','Shock']],
 ['Curve.Angry',['Angry']],['Curve.Sad',['Sad']],['Curve.Thinking',['Thinking']]
];
export function blendFace(c,a,b,t,out){
 for(let i=0;i<39;i++)out[i]=(1-t)*(a?.[i]??0)+t*(b?.[i]??0);
 if(!c.actorFace||!a||!b||t<=0||t>=1)return;
 const d=c.faceMesh.morphTargetDictionary;
 for(const [name,drivers] of arcs){
  const k=d[name];
  if(a[k]||b[k])continue;
  let delta=0;
  for(const n of drivers)delta+=b[d[n]]-a[d[n]];
  out[k]=Math.min(1,Math.abs(delta))*4*t*(1-t);
 }
}
// Render a transient interpolation without saving a half-completed selection.
export function drawTransitions(chars,draw,again){
 const active=[],now=performance.now();
 for(const c of chars){
  const tr=c.transition;
  if(!tr)continue;
  const w=c.faceMesh.morphTargetInfluences,t=Math.min(1,(now-tr.start)/220);
  if(t>=1||tr.end.some((v,i)=>v!==w[i])){delete c.transition;continue}
  active.push(c);
  blendFace(c,tr.startFace,tr.end,t*t*(3-2*t),w);
 }
 try{draw()}finally{
  for(const c of active)c.transition.end.forEach((v,i)=>c.faceMesh.morphTargetInfluences[i]=v);
  if(active.length)again();
 }
}
