// Run on the local editor page with ?debug. Used by browser_test.py.
async () => {
  const p=window.poseme, {grip,makeClip,region}=await import('./studio.js');
  const check=(ok,text)=>{if(!ok)throw new Error(text);};
  const summary={};
  const state=()=>JSON.stringify(p.sceneState().chars);
  const pos=j=>j.getWorldPosition(new p.THREE.Vector3());
  for (const [type,count] of Object.entries({mallow:57,pico:33,mochi:58})) {
    await p.loadScene({chars:[]});
    const c=await p.addCharacter(type);p.select({char:c,quiet:true});
    const bones=Object.values(c.joints);
    check(bones.length===count,type+' missing bones');
    const valid=()=>bones.every(b=>Math.abs(b.quaternion.length()-1)<1e-5 && pos(b).toArray().every(Number.isFinite));
    const poses=Object.keys(p.posesFor(c)),actions=Object.keys(p.actionsFor(c));
    const unique = new Set();
    for(const name of poses) {
      p.applyPreset(c,name);
      check(valid(),type+' invalid pose '+name);
      unique.add(state());
    }
    check(unique.size===poses.length,type+' duplicate poses');
    p.applyPreset(c,'T-pose');
    // Body-only T-pose keeps the previous grip; reset both hands before
    // checking that a left-hand grip leaves the right hand at its bind pose.
    grip(c,'Open','Both');
    grip(c,'Fist','Left');
    check(c.joints.Index1L.quaternion.angleTo(c.joints.Index1L.userData.rest)>.1,'left hand not curled');
    check(c.joints.Index1R.quaternion.angleTo(c.joints.Index1R.userData.rest)<.002,'right hand moved');
    const saved=bones.map(b=>b.quaternion.clone());
    p.mirror(c);
    check(c.joints.Index1R.quaternion.angleTo(c.joints.Index1R.userData.rest)>.1,'mirror finger');
    p.mirror(c);
    check(bones.every((b,i)=>b.quaternion.angleTo(saved[i])<.002),'double mirror changed '+type);
    for(const name of actions) {
      const clip=makeClip(c,name);
      const seen=new Set();
      for(let i=0;i<=20;i++){
        clip.sample(i/20);
        check(valid(),type+' invalid clip '+name);
        seen.add(state());
      }
      check(seen.size>2,'static action '+name);
    }
    for(const side of ['L','R']) for(const key of type==='pico'?['Hand']:['Hand','Foot']){
      p.applyPreset(c,'T-pose');
      const end=c.joints[key+side], chain=p.ikChainFor(c,end);
      check(chain,'no IK '+key+side);
      const target=pos(end).lerp(pos(chain.js[0]),.25);
      target.z+=.075;
      p.solveIK(chain,target);
      check(pos(end).distanceTo(target)<.002,type+' IK miss '+key+side+' '+pos(end).distanceTo(target));
    }
    p.applyPreset(c,'Wave');
    const prev=state();
    p.preview(actions.at(-1));p.getMotion().clip.sample(.4);p.finishMotion(false);
    check(state()===prev,'cancel lost pose '+type);
    p.preview('Hello');p.getMotion().clip.sample(.37);p.finishMotion(true);
    const held=state();check(held!==prev,'frame not held');
    await p.undo();check(state()===prev,'undo failed '+type);
    await p.ACTS.redo();check(state()===held,'redo failed '+type);
    const roundTrip=JSON.parse(JSON.stringify(p.sceneState()));
    await p.loadScene(roundTrip);check(state()===held,'save/load failed '+type);
    summary[type]={bones:count,poses:poses.length,actions:actions.length};
  }
  const before=state();
  try{await p.loadScene({chars:[{type:'pico',joints:{}}]});}catch{}
  check(before===state(),'bad scene overwrote work');
  await p.loadScene({chars:[]});
  const old=await p.addCharacter('poseme');
  p.applyPreset(old,'Run');p.mirror(old);
  const st=p.sceneState();await p.loadScene(st);
  check(p.chars[0].type==='poseme','legacy load');
  return summary;
}
