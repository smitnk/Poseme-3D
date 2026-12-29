import {guardJoint} from './joint-limits.js';
// Two independently captured thumbsticks. Controls work directly on the live
// skeleton so scene JSON, keyframes, IK, skinning and export use the same pose.
import {Vector3,Quaternion,MathUtils} from 'three';
import {lift,grip,grips,region} from './studio.js';
import {gripOptions} from './adapters.js';
import {supportHeight} from './grounding.js';

const vec=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const X=vec(1),Y=vec(0,1),Z=vec(0,0,1);
const pos=b=>b.getWorldPosition(vec());
const world=b=>b.getWorldQuaternion(new Quaternion());
const axis=(a,angle)=>new Quaternion().setFromAxisAngle(a,angle);
function orient(b,q) {
  b.quaternion.copy(world(b.parent).invert().multiply(q)).normalize();
}
function rotate(b,a,n) {
  if(n)orient(b,axis(a,n).multiply(world(b)));
}
function cssButton(text,title,fn){
  const b=document.createElement('button');
  b.textContent=text;b.title=title;b.setAttribute('aria-label',title);
  b.onclick=fn;
  return b;
}
const icons={
  cancel:'M5 5L19 19M5 19L19 5',
  back:'M9 5L3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
  forward:'M15 5l6 6-6 6m6-6H10a6 6 0 0 0-6 6v2',
  fit:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M8 12h8m-4-4v8',
  eye:'M2 12Q12-3 22 12Q12 27 2 12ZM15 12a3 3 0 1 0-6 0a3 3 0 1 0 6 0',
  done:'M4 12l5 5L20 6',
  frame:'M12 2l10 10-10 10L2 12Z M8 12h8m-4-4v8'
};
function icon(k,title,fn){
  const b=cssButton('',title,fn);
  b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>';return b;
}
const names={UpperArm:'Shoulder',Forearm:'Elbow',Hand:'Hand',Thigh:'Hip',Shin:'Knee',Foot:'Foot',Shoulder:'Collar',Body:'Chassis',UpperChest:'Upper chest'};
function pretty(n){
  const m=n.match(/^(.+)([LR])$/);
  if(!m)return names[n]||n;
  return (m[2]==='L'?'Left ':'Right ')+(names[m[1]]||m[1]).toLowerCase();
}
const NS='http://www.w3.org/2000/svg';
function svg(tag,attrs){
  const s=document.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(attrs))s.setAttribute(k,v);
  return s;
}

export function createPad({c,stage,camera,touchOnly=false,limits,setLimits,ikChainFor,solveIK,snapshot,restore,requestRender,finish,addFrame,frameScene,initial,proxy}){
  const j=c.joints, all=Object.keys(j), find=(...keys)=>keys.map(k=>j[k]).find(Boolean);
  const spine=[find('Spine','spine','Body'),find('Chest','chest'),j.UpperChest].filter(Boolean);
  const pelvis=find('Hips','hips','Body','Root');
  const sides=['L','R'];
  const limbs=sides.flatMap(s=>[find('Hand'+s,'wrist'+s),find('Foot'+s,'ankle'+s)])
    .filter(Boolean).map(b=>ikChainFor(c,b)).filter(Boolean);
  const legs=limbs.filter(a=>a.leg);
  const key=b=>all.find(n=>j[n]===b);
  const bones=proxy?{}:{'@body':c.group};
  if(spine.length)bones['@torso']=spine[0];
  if(pelvis)bones['@hips']=pelvis;
  Object.assign(bones,j);
  const label=n=>({'@body':'Whole body','@torso':'Torso','@hips':legs.length?'Hips · feet planted':'Body pivot'}[n]||pretty(n));
  let part=key(initial)||(spine.length?'@torso':'@body'),mode='',fine=false,guides=true;
  let chain,link,footPins,elbowPole,goal,anchor,active=false,last=0,dirty=false;
  const history=[],future=[],start=snapshot();
  const root=document.createElement('div');
  root.id='pose-pad';
  root.innerHTML='<div class="pad-top"></div><div class="pad-parts"></div><div class="pad-tools"></div><div class="pad-modes"></div>';
  const el=q=>root.querySelector(q);
  const overlay=svg('svg',{class:'pad-guides','aria-hidden':'true'});
  root.prepend(overlay);
  stage.append(root);
  const picker=document.createElement('select');
  picker.setAttribute('aria-label','Body part');
  const groups=new Map();
  for(const k of Object.keys(bones)){
    const group=k.startsWith('@')?'Body controls':region(k);
    if(!groups.has(group)){
      const opt=document.createElement('optgroup');opt.label=group;
      groups.set(group,opt); picker.append(opt);
    }
    groups.get(group).append(new Option(label(k),k));
  }
  picker.onchange=()=>choose(picker.value);
  const undo=icon('back','Undo pad edit',()=>travel(history,future));
  const redo=icon('forward','Redo pad edit',()=>travel(future,history));
  const eye=icon('eye','Show rig',()=>{guides=!guides;overlay.style.display=guides?'':'none';sync()});
  const done=icon('done',proxy?.label||'Done posing',()=>finish(true));
  done.className='pad-done';done.append(proxy?.label||'Done');
  const fit=icon('fit','Frame character',()=>{stop();frameScene()});
  const frame=icon('frame','Add pose to action',()=>{stop();addFrame()});frame.append('Key');
  const top=el('.pad-top');
  top.append(undo,redo,picker,eye,fit);
  if(proxy){
    root.classList.add('skeleton-editor');
    top.append(icon('cancel','Cancel skeleton',()=>finish(false)));
  }else if(c.studio)top.append(frame);
  top.append(done);
  let drag=null,axisLock='free',captions=[],limitHit=false;
  const options=document.createElement('div');options.className='pad-options';
  const lock=document.createElement('select');lock.setAttribute('aria-label','Direction lock');
  lock.onchange=()=>{stop();axisLock=lock.value;sync()};
  const safety=cssButton('Limits','Joint limits',()=>{
    stop();limits=!limits;setLimits(limits);sync();
  });
  const finger=cssButton('Touch','Touch only',()=>{
    stop();touchOnly=!touchOnly;
    if(touchOnly){guides=true;overlay.style.display=''}
    sync();
  });
  const untwist=cssButton('Untwist','Remove limb twist',()=>edit(()=>{
    const limb=chain||link;
    if(!limb)return;
    const [a,b,end]=limb.js;
    // Preserve the direction of the forearm while removing upper-arm roll.
    const saved=world(b);
    guardJoint(a,true);orient(b,saved);
    guardJoint(b,true);guardJoint(end,true);
  }));
  options.append(finger,lock);
  if(c.studio)options.append(safety,untwist);
  const hint=document.createElement('div');hint.className='pad-hint';
  top.insertBefore(options,eye);root.append(hint);
  function feedback(text,blocked=false){
    hint.classList.toggle('blocked',blocked);
    if(hint.textContent!==text)hint.textContent=text;
  }
  function resting(){
    feedback(touchOnly&&guides?'Drag a joint  ·  Swipe empty space to orbit':'');
  }
  const shortcuts=new Map();
  for(const [k,text] of [['@body','Body'],['@torso','Torso'],['@hips',legs.length?'Hips':'Pivot']]){
    if(!bones[k])continue;
    const b=cssButton(text,text,()=>choose(k));shortcuts.set(k,b);el('.pad-parts').append(b);
  }
  const precise=cssButton('Fine','Fine control',()=>{fine=!fine;sync()});
  el('.pad-tools').append(precise,cssButton('Reset','Reset selected control',()=>edit(resetPart)));
  if(c.studio)el('.pad-tools').append(cssButton('Floor','Place on floor',()=>edit(()=>{
    const height=supportHeight(c);
    if(height!==null){
      // Account for vertical placement in the scene as well as root lift.
      const v=c.group.worldToLocal(vec(c.group.position.x,0,c.group.position.z));
      lift(c,c.offset-height+v.y);
    }
  })));
  if(proxy?.gizmos)el('.pad-parts').append(cssButton('Gizmos','Apply and edit with gizmos',proxy.gizmos));
  if(proxy)el('.pad-tools').append(cssButton('Idle','Reset skeleton to idle',()=>edit(proxy.idle)));
  function sync(){
    safety.setAttribute('aria-pressed',limits);
    finger.setAttribute('aria-pressed',touchOnly);
    root.classList.toggle('touch-only',touchOnly);
    untwist.hidden=!(chain||link);
    lock.classList.toggle('locked',axisLock!=='free');
    pads.forEach((p,i)=>{
      const text=axisLock==='free'?captions[i]:lock.selectedOptions[0].text;
      p.caption.textContent=text;p.wheel.setAttribute('aria-label',text);
    });
    if(!active&&!drag)resting();
    undo.disabled=!history.length;redo.disabled=!future.length;
    eye.setAttribute('aria-pressed',guides);
    precise.setAttribute('aria-pressed',fine);
    shortcuts.forEach((b,k)=>b.setAttribute('aria-pressed',k===part));
    requestRender();
  }
  function save(){
    history.push(snapshot());if(history.length>60)history.shift();
    future.length=0;dirty=true;sync();
  }
  function edit(fn){stop();save();fn();sync()}
  function travel(from,to){
    stop();if(!from.length)return;
    to.push(snapshot());restore(from.pop());sync();
  }
  function resetPart(){
    if(part==='@body'){
      c.group.position.fromArray(start.pos);c.group.quaternion.fromArray(start.rot);
      if(c.studio)lift(c,start.offset);
      return;
    }
    if(part==='@hips'){
      c.group.position.fromArray(start.pos);
      if(c.studio)lift(c,start.offset);
    }
    const list=part==='@torso'?spine:part==='@hips'?[pelvis,...legs.flatMap(x=>x.js)]:
      mode==='Reach'?chain.js:mode==='Bend'&&link?link.js.slice(0,2):[bones[part]];
    for(const b of list)b.quaternion.fromArray(start.joints[key(b)]);
  }
  const pads=[0,1].map(i=>{
    const box=document.createElement('div');
    box.className='pad-stick '+(i?'pad-right':'pad-left');
    box.innerHTML='<span></span><div class="pad-wheel"><div class="pad-cross"></div><div class="pad-knob"></div></div>';
    root.append(box);
    const wheel=box.querySelector('.pad-wheel'),knob=box.querySelector('.pad-knob');
    const pad={id:null,x:0,y:0,knob,caption:box.firstChild,wheel};
    wheel.setAttribute('role','group');
    wheel.onpointerdown=e=>{
      if(pad.id!==null||drag)return;
      e.preventDefault();wheel.setPointerCapture(e.pointerId);
      pad.id=e.pointerId;
      if(!active){active=true;last=performance.now();anchor=null;prepare()}
      update(e);
    };
    function update(e){
      if(e.pointerId!==pad.id)return;
      const r=wheel.getBoundingClientRect(),range=r.width*.36;
      const dx=(e.clientX-r.x-r.width/2)/range,dy=(e.clientY-r.y-r.height/2)/range;
      const d=Math.hypot(dx,dy),m=d?MathUtils.clamp((d-.09)/.91,0,1)/d:0;
      pad.x=dx*m;pad.y=dy*m;
      if(axisLock!=='free'){
        // In single-axis mode either thumb can drive the selected channel.
        pad.x=Number(axisLock)%2===0?pad.x:0;
        pad.y=Number(axisLock)%2===1?pad.y:0;
      }
      knob.style.transform='translate('+pad.x*range+'px,'+pad.y*range+'px)';
      wheel.classList.add('held');requestRender();
    }
    wheel.onpointermove=update;
    wheel.onpointerup=wheel.onpointercancel=wheel.onlostpointercapture=e=>{
      if(e.pointerId!==pad.id)return;
      tick(performance.now());release(pad);active=pads.some(p=>p.id!==null);if(!active)resting();
    };
    return pad;
  });
  function release(p){
    p.id=null;p.x=p.y=0;p.knob.style.transform='';p.wheel.classList.remove('held');
  }
  function stop(){pads.forEach(release);active=false;drag=null;resting();requestRender()}
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',stop);
  function choose(k,wanted){
    stop();part=k;picker.value=k;
    const b=bones[k];
    chain=ikChainFor(c,b);
    link=limbs.find(l=>l.js.slice(0,2).includes(b));
    const modes=k==='@body'?['Move','Rotate']:k==='@torso'?['Bend','Rotate']:
      k==='@hips'?['Shift','Rotate']:chain?['Reach','Rotate']:link?['Bend','Rotate']:['Rotate'];
    mode=wanted||modes[0];
    const bar=el('.pad-modes');bar.replaceChildren();
    for(const m of modes){
      const button=cssButton(m,m+' mode',()=>choose(k,m));
      button.setAttribute('aria-pressed',m===mode);bar.append(button);
    }
    if(c.studio && c.canGrip!==false && /^Hand[LR]$/.test(k)){
      const hand=document.createElement('select');
      hand.setAttribute('aria-label','Grip');
      hand.append(new Option('Grip',''));
      for(const style of gripOptions(c)||grips)hand.append(new Option(style,style));
      hand.onchange=()=>{
        if(hand.value)edit(()=>grip(c,hand.value,k.endsWith('L')?'Left':'Right'));
        hand.value='';
      };
      bar.append(hand);
    }
    captions={
      Move:['Move · Lift','Turn · Depth'],Shift:['Slide · Height','Turn · Depth'],
      Reach:['Reach · Lift',chain?.leg?'Knee · Depth':'Elbow · Depth'],
      Rotate:['Roll · Pitch','Turn · Twist'],
      Bend:k==='@torso'?['Lean · Fold','Twist · Arch']:['Swing · Lift','Swivel · Bend']
    }[mode];
    const labels=captions.flatMap(x=>x.split(' · '));
    if(['Reach','Move','Shift'].includes(mode))labels.splice(0,2,'Horizontal','Vertical');
    lock.replaceChildren(new Option('Free axes','free'));
    labels.forEach((name,i)=>lock.append(new Option((i%2?'↕ ':'↔ ')+name,i)));
    if(axisLock!=='free'&&axisLock!=='0'&&axisLock!=='1'&&!(axisLock==='3'&&labels[3]==='Depth'))axisLock='free';
    lock.value=axisLock;

    sync();
  }
  // Keep a stable bend plane when a limb reaches full extension.
  function poleFor(l){
    const [a,b,end]=l.js;
    const line=pos(end).sub(pos(a)).normalize();
    const pole=pos(b).sub(pos(a));
    pole.addScaledVector(line,-pole.dot(line));
    if(pole.length()<.012)pole.copy(Z).applyQuaternion(world(c.group)).multiplyScalar(l.leg?1:-1);
    return pole.normalize();
  }
  function prepare(){
    if(mode==='Reach'){
      elbowPole=poleFor(chain);goal=pos(chain.js[2]);
    }
    if(mode==='Shift'){
      footPins=legs.map(l=>({l,target:pos(l.js[2]),q:world(l.js[2]),pole:poleFor(l)}));
    }
  }
  function tick(now){
    if(!active)return;
    const dt=MathUtils.clamp((now-last)/1000,0,.075)*(fine ? .23 : 1);
    last=now;
    let [{x,y},{x:u,y:v}]=pads;
    if(axisLock!=='free'){
      const channels=[0,0,0,0];
      channels[Number(axisLock)]=MathUtils.clamp(x+u+y+v,-1,1);
      [x,y,u,v]=channels;
    }
    if(!dt||!(x||y||u||v))return;
    if(!anchor){save();anchor=true;}
    applyInput(x,y,u,v,dt);
  }
  function checkLimits(){
    if(!limits||!c.studio)return false;
    const touched=part==='@torso'?spine:part==='@hips'?[pelvis,...legs.flatMap(l=>l.js)]:
      mode==='Reach'?chain.js.slice(0,2):mode==='Bend'&&link?link.js.slice(0,2):[bones[part]];
    return touched.map(joint=>guardJoint(joint)).some(Boolean);
  }
  function report(x,y,u,v){
    const values=[x,y,u,v];
    const words=captions.flatMap(s=>s.split(' · '));
    const detail=values.map((z,i)=>Math.abs(z)<.001?'':words[i]+' '+(i%2?(z<0?'↑':'↓'):(z<0?'←':'→'))).filter(Boolean);
    feedback(limitHit?'Limit reached':detail.join('   ·   '),limitHit);
    requestRender();
  }
  // If the desired position is outside the reachable shell, stop on
  // the locked line. Radial clamping alone would move the other axis.
  function reach(target){
    const [base,mid,end]=chain.js, a=pos(base),b=pos(mid),origin=pos(end);
    const l1=a.distanceTo(b),l2=b.distanceTo(origin);
    const max=l1+l2-.00011, min=limits?
      Math.sqrt(l1*l1+l2*l2+2*l1*l2*Math.cos(2.53)):Math.abs(l1-l2)+.00011;
    const locked=axisLock!=='free';
    const requested=target.clone();
    const distance=a.distanceTo(target);
    if(locked&&(distance>max||distance<min)){
      const radius=distance>max?max:min;
      const travel=target.clone().sub(origin);
      const length=travel.length();
      travel.normalize();
      const offset=origin.clone().sub(a),dot=offset.dot(travel);
      const det=dot*dot+radius*radius-offset.lengthSq();
      const t=-dot+(distance>max?1:-1)*Math.sqrt(Math.max(0,det));
      target.copy(origin).addScaledVector(travel,MathUtils.clamp(t,0,length));
    }
    const old=locked?chain.js.map(j=>j.quaternion.clone()):null;
    const footQ=chain.leg?world(end):null;
    solveIK({...chain,poleHint:elbowPole},target);
    const blocked=checkLimits();
    if(footQ)orient(end,footQ);
    if(locked&&pos(end).distanceTo(target)>.001*c.size){
      chain.js.forEach((j,i)=>j.quaternion.copy(old[i]));
      return true;
    }
    return blocked||pos(end).distanceTo(requested)>.002*c.size;
  }
  function applyInput(x,y,u,v,dt){
    let stopped=false;
    const q=world(c.group),a=X.clone().applyQuaternion(q),b=Y.clone().applyQuaternion(q),d=Z.clone().applyQuaternion(q);
    const r=dt*1.08, step=dt*(c.size||1)*.55;
    const right=X.clone().applyQuaternion(camera.quaternion),up=Y.clone().applyQuaternion(camera.quaternion);
    const depth=Z.clone().applyQuaternion(camera.quaternion);
    const bone=bones[part];
    if(mode==='Reach'){
      const [base,,end]=chain.js;
      goal.addScaledVector(right,x*step).addScaledVector(up,-y*step).addScaledVector(depth,v*step);
      const dir=goal.clone().sub(pos(base)).normalize();
      if(dir.lengthSq()>.5){
        elbowPole.applyAxisAngle(dir,u*r);
        stopped=reach(goal);
        goal.copy(pos(end));
      }
    } else if(mode==='Move'||mode==='Shift'){
      right.y=0;right.normalize();
      depth.crossVectors(right,Y);
      c.group.position.addScaledVector(right,x*step).addScaledVector(depth,v*step);
      if(mode==='Shift'&&c.studio)lift(c,c.offset-y*dt*.65);
      else c.group.position.y-=y*step;
      rotate(bone,Y,u*r);
      if(mode==='Shift')for(const pin of footPins){
        solveIK({...pin.l,poleHint:pin.pole},pin.target);
        orient(pin.l.js[2],pin.q);
      }
    } else if(mode==='Rotate'){
      rotate(bone,d,-x*r);rotate(bone,a,y*r);rotate(bone,b,u*r);
      const child=bone.children.find(o=>o.isBone || all.some(k=>j[k]===o));
      const along=c.studio?(bone.userData.axis||Y).clone().applyQuaternion(world(bone)):child?pos(child).sub(pos(bone)):X.clone().applyQuaternion(world(bone));
      if(along.lengthSq()>1e-9)rotate(bone,along.normalize(),v*r);
    } else if(part==='@torso'){
      for(const joint of spine){
        rotate(joint,d,-x*r/spine.length);
        rotate(joint,a,y*r/spine.length);
        rotate(joint,b,u*r/spine.length);
      }
      rotate(spine.at(-1),a,v*r);
    } else if(link){
      const [base,mid,end]=link.js;
      const side=key(base).endsWith('L')?1:-1;
      rotate(base,link.leg?d:b,x*r);
      rotate(base,link.leg?a:d,-y*r*(link.leg?-1:side));
      const along=pos(mid).sub(pos(base)).normalize();
      rotate(base,along,u*r);
      const lower=pos(end).sub(pos(mid)).normalize();
      const hinge=along.clone().cross(lower);
      if(hinge.lengthSq()<1e-6)hinge.crossVectors(along,d.clone().multiplyScalar(link.leg?-1:1));
      const angle=along.angleTo(lower);
      if(hinge.lengthSq()>1e-8)rotate(mid,hinge.normalize(),MathUtils.clamp(angle-v*r,0,2.85)-angle);
    }
    limitHit=mode==='Reach'?stopped:checkLimits();report(x,y,u,v);
  }

  // Screen-space widgets remain readable at different zoom levels.
  const handles=new Map(),lines=[];
  const add=(k,shape,side='')=>{
    if(!bones[k]||handles.has(k))return;
    const g=svg('g',{'data-part':k,class:'pad-node '+side,role:'button','aria-label':label(k)});
    g.append(svg('circle',{r:14,fill:'transparent',stroke:'none'}));
    g.append(svg('circle',{class:'pad-halo',r:14}));
    const mark=shape==='ring'?svg('ellipse',{rx:24,ry:7}):
      shape==='box'?svg('rect',{x:-9,y:-9,width:18,height:18,rx:5}):
      svg('circle',{r:shape==='head'?10:6});
    mark.setAttribute('class','pad-mark');g.append(mark);
    g.append(svg('circle',{r:2,class:'pad-center'}));
    g.onpointerdown=e=>beginDrag(e,k);
    handles.set(k,g);overlay.append(g);
  };
  function connect(a,b){
    if(!handles.has(a)||!handles.has(b))return;
    const line=svg('line',{});overlay.prepend(line);lines.push({a,b,line});
  }
  const head=key(find('Head','head'));
  add('@hips','ring');add('@torso','ring');add(head,'head');
  connect('@hips','@torso');connect('@torso',head);
  for(const l of limbs){
    const keys=l.js.map(key);
    keys.forEach((n,i)=>add(n,i===2?'box':'dot',n.endsWith('L')?'left':'right'));
    connect(l.leg?'@hips':'@torso',keys[0]);connect(keys[0],keys[1]);connect(keys[1],keys[2]);
  }
  if(c.type==='pico'){
    add('Roller','box');add('ReceiverL','dot','left');add('ReceiverR','dot','right');
  }
  const cursor=svg('circle',{r:12,class:'pad-cursor'});overlay.append(cursor);
  cursor.style.pointerEvents='visibleStroke';
  cursor.onpointerdown=e=>beginDrag(e,part);
  function beginDrag(e,k){
    if(drag||active||e.button!==0)return;
    e.preventDefault();e.stopPropagation();
    if(k!==part)choose(k);
    limitHit=false;
    const node=e.currentTarget;
    node.setPointerCapture(e.pointerId);
    const bone=bones[k];
    const handle=mode==='Bend'&&link?link.js[1]:
      k==='@body'?pelvis||c.group:bone;
    const origin=pos(handle);
    const screen=origin.clone().project(camera);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,
      origin,screen,handle,node,started:false};
    prepare();
  }
  function moveDrag(e){
    const d=drag;
    if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.started){
      if(Math.hypot(dx,dy)<3)return;
      save();d.started=true;
    }
    let mx=e.clientX-d.lastX,my=e.clientY-d.lastY;
    d.lastX=e.clientX;d.lastY=e.clientY;
    const factor=fine ? .23 : 1;
    const index=Number(axisLock);
    const speed=factor*2.65/Math.min(stage.clientWidth,stage.clientHeight);
    // Relative manipulation for rotations. The same named channels are
    // available to both fingers and sticks, including twist and swivel.
    const linear=['Reach','Shift','Move'].includes(mode);
    const swing=mode==='Bend'&&link&&!(index>=2);
    if(linear?index===2:!swing){
      const v=[mx,my,0,0];
      if(axisLock!=='free'){v.fill(0);v[index]=index%2?my:mx}
      const steps=Math.max(1,Math.ceil(Math.hypot(mx,my)*speed/.12));
      for(let i=0;i<steps;i++)applyInput(...v,speed/steps);
      return;
    }
    const delta=vec(dx*2/stage.clientWidth,-dy*2/stage.clientHeight,0).multiplyScalar(factor);
    if(index===0)delta.y=0;
    if(index===1||index===3)delta.x=0;
    let target=d.screen.clone().add(delta).unproject(camera);
    if(index===3){
      // Pull down to bring the handle towards the camera.
      target=d.origin.clone().addScaledVector(camera.position.clone().sub(d.origin).normalize(),
        -Math.sign(delta.y)*target.distanceTo(d.origin));
    }
    if(mode==='Reach'){
      limitHit=reach(target);
    }else if(mode==='Bend'){
      const [base,mid]=link.js;
      const from=pos(mid).sub(pos(base)),toward=target.clone().sub(pos(base));
      if(toward.lengthSq()>1e-9)orient(base,new Quaternion().setFromUnitVectors(from.normalize(),toward.normalize()).multiply(world(base)));
    }else{
      const shift=target.clone().sub(pos(d.handle));
      if(mode==='Shift'&&c.studio){
        lift(c,c.offset+shift.y/c.size);shift.y=0;
      }
      c.group.position.add(shift);
      if(mode==='Shift')for(const pin of footPins){
        solveIK({...pin.l,poleHint:pin.pole},pin.target);orient(pin.l.js[2],pin.q);
      }
    }
    if(mode!=='Reach')limitHit=checkLimits();
    if(index===3)feedback(limitHit?'Limit reached':dy>0?'Depth · closer':'Depth · farther',limitHit);
    else feedback(limitHit?'Limit reached':label(part)+'  '+(delta.x<-.001?'←':delta.x>.001?'→':'')+(delta.y<-.001?'↓':delta.y>.001?'↑':''),limitHit);
    requestRender();
  }
  const trace=svg('line',{class:'pad-trace'});
  const tip=svg('circle',{class:'pad-tip',r:16});
  overlay.append(trace,tip);
  function endDrag(e){
    if(drag?.id!==e.pointerId)return;
    if(e.type==='pointerup'&&(e.clientX!==drag.lastX||e.clientY!==drag.lastY))moveDrag(e);
    drag=null;resting();requestRender();
  }
  overlay.onpointermove=moveDrag;
  overlay.onpointerup=overlay.onpointercancel=overlay.onlostpointercapture=endDrag;
  function draw(){
    if(!guides)return;
    trace.style.display=tip.style.display=drag?.started?'':'none';
    if(drag?.started){
      const rect=stage.getBoundingClientRect();
      const x=drag.lastX-rect.left,y=drag.lastY-rect.top;
      trace.setAttribute('x1',drag.x-rect.left);trace.setAttribute('y1',drag.y-rect.top);
      trace.setAttribute('x2',x);trace.setAttribute('y2',y);
      tip.setAttribute('cx',x);tip.setAttribute('cy',y);
      tip.classList.toggle('blocked',limitHit);
    }
    const W=stage.clientWidth,H=stage.clientHeight,xy=new Map();
    function project(k){
      const o=k==='@torso'?(j.Chest||j.chest||spine[0]):k==='@body'?pelvis||c.group:bones[k];
      const p=pos(o);
      if(k===head && c.studio&&!c.retarget)p.y+=.39*c.size;
      if(k==='@hips'&&c.type==='pico')p.y-=.16*c.size;
      p.project(camera);
      return [(p.x+1)*W/2,(1-p.y)*H/2,Math.abs(p.z)<=1];
    }
    for(const [k,g] of handles){
      const point=project(k);xy.set(k,point);
      g.setAttribute('transform','translate('+point[0]+' '+point[1]+')');
      g.style.display=point[2]?'':'none';
      g.classList.toggle('chosen',part===k);
    }
    for(const {a,b,line} of lines){
      const m=xy.get(a),n=xy.get(b);
      line.style.display=m[2]&&n[2]?'':'none';
      line.setAttribute('x1',m[0]);line.setAttribute('y1',m[1]);
      line.setAttribute('x2',n[0]);line.setAttribute('y2',n[1]);
    }
    const p=project(part);
    cursor.style.display=handles.has(part)||!p[2]?'none':'';
    cursor.setAttribute('cx',p[0]);cursor.setAttribute('cy',p[1]);
  }
  choose(part);
  return {tick,draw,finish,close(){
    stop();window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',stop);
    root.remove();return dirty&&history.length>0;
  }};
}
