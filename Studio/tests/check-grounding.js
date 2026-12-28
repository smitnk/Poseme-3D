// Run against the loaded editor (?debug). Inspect deformed skin, not ankle
// coordinates or the reduced samples used to solve the preset offsets.
async () => {
  const p=window.poseme,T=p.THREE;
  const {makeClip,applyFrame,captureFrame,poseRig,posesFor,timeline,actionsFor,newAction,validAction}=await import('./studio.js');
  const {catalog}=await import('./catalog.js');
  const report={},failed=[];
  const check=(ok,what)=>{if(!ok)failed.push(what)};
  for(const type of ['pico','biscuit','mochi','mallow']){
    await p.loadScene({chars:[]});
    const c=await p.addCharacter(type);
    const idle=captureFrame(c), v=new T.Vector3(), local=new T.Matrix4();
    const meshes=[];
    c.group.traverse(m=>{if(m.isSkinnedMesh) meshes.push(m)});
    const skinFloor=(step=1)=>{
      c.group.updateMatrixWorld(true);
      local.copy(c.group.matrixWorld).invert();
      let floor=Infinity;
      for(const m of meshes) {
        m.skeleton.update();
        const toLocal=new T.Matrix4().multiplyMatrices(local,m.matrixWorld);
        for(let i=0,n=m.geometry.attributes.position.count; i<n; i+=step)
          floor=Math.min(floor,m.getVertexPosition(i,v).applyMatrix4(toLocal).y);
      }
      return floor;
    };
    let maxError=0, drift=0, worst='', n=0;
    const cases=type==='pico'?
      {'Roll':[.25,.5,.75],Slalom:[.25,.75],'Bot · Servo dance':[.5]}:
      {'Push-ups':[.35,.5,1], 'Rest lying down':[.6,1], Crawl:[.5],
        'Kneeling repair':[.47], 'Slow collapse':[1], 'Stomach hit reaction':[.25],
        'Limp on the left':[.58], 'Front kick':[.46], 'Knocked backward':[0,.25,.4,.5,.6,.8,1],
        'Deep slip left':[.5], 'Tucked landing recovery':[.25]};
    const presets=catalog(c);
    for(const [name,times] of Object.entries(cases)) {
      applyFrame(c,idle);
      const clip=makeClip(c,name);
      const meta=presets.byName[name];
      for (const t of times){
        clip.sample(t);
        const y=skinFloor(),e=Math.abs(y);
        if(e>maxError){maxError=e;worst=name+' '+t}
        n++;
        check(e<.013,type+' '+name+' t='+t+' floor='+y.toFixed(5));
      }
      // Scrubbing either direction about every key must not change the baked
      // translation abruptly. The same key must agree with its still preset.
      const k=timeline(clip.data).length-1;
      for(let j=1;j<k;j++){
        const f=j/k;
        clip.sample(f-.000001);
        const start=c.offset;
        clip.sample(f+.000001);
        drift=Math.max(drift,Math.abs(c.offset-start));
      }
      if(meta){
        check(clip.duration===meta.duration && clip.data.frames.length===meta.frames.length &&
          clip.data.loop===meta.loop && clip.data.curve==='linear',type+' source timing changed: '+name);
        if(['Push-ups','Deep slip left','Bot · Servo dance'].includes(name)){
          for(let i=0;i<meta.frames.length;i++){
            applyFrame(c,idle);
            poseRig(c,meta.frames[i]);
            const key=clip.data.frames[i];
            check(Math.abs(key.y-c.offset)<1e-6,type+' source height changed: '+name);
            for(const [k,joint] of Object.entries(c.joints)){
              const q=new T.Quaternion().fromArray(key.joints[k]);
              check(q.angleTo(joint.quaternion)<1e-6,type+' source shape changed: '+name+' '+k);
            }
          }
        }
        applyFrame(c,idle);
        poseRig(c,posesFor(c)[meta.poseName]);
        check(Math.abs(c.offset-clip.data.frames[meta.poseIndex].y)<.00001,type+' pose/action offset mismatch: '+name);
      }
    }
    // These short, classic leg actions used to dip halfway between keys.
    // Recreate the original authored timeline as a custom file. Its duration,
    // loop and rotations must agree; only height may change at intermediate
    // samples. Check actual skin near each problem time, not reduced probes.
    let maxAngle=0, maxKeys=0;
    const classic=type==='pico'?{}:{Sprint:.3229,Walk:.125,Lunges:.125,
      'Jumping jacks':.125,Groove:.375,Squat:1/6,Skating:.073,Leap:.125};
    const actions=actionsFor(c);
    for(const [name,t] of Object.entries(classic)) {
      applyFrame(c,idle);
      const clip=makeClip(c,name);
      const [duration,...poses]=actions[name];
      const raw=poses.map(pose=>{
        applyFrame(c,idle);
        poseRig(c,pose);
        return captureFrame(c);
      });
      const curve=['Walk','Sprint','Skating'].includes(name)?'linear':'smooth';
      const file=newAction(type,name,raw,duration,curve,true);
      const original=JSON.stringify(file);
      const reference=makeClip(c,JSON.parse(original));
      check(JSON.stringify(reference.data)===original,type+' changed a custom file: '+name);
      check(clip.duration===reference.duration && clip.data.loop && validAction(c,clip.data),
        type+' invalid classic action: '+name);
      maxKeys=Math.max(maxKeys,clip.data.frames.length);
      const a=new T.Quaternion(),b=new T.Quaternion();
      for(let i=0;i<=48;i++) {
        const key=i%(48/(raw.length-1))===0;
        reference.sample(i/48);
        const before=captureFrame(c);
        clip.sample(i/48);
        if(key)check(Math.abs(c.offset-before.y)<1e-6,type+' moved an authored key: '+name);
        let angle=0;
        for(const [k,joint] of Object.entries(c.joints)) {
          a.copy(joint.quaternion).normalize(); b.fromArray(before.joints[k]).normalize();
          angle=Math.max(angle,a.angleTo(b));
        }
        maxAngle=Math.max(maxAngle,angle);
        check(angle<((key||curve==='linear')?1e-6:.021),type+' rotation drift: '+name);
      }
      clip.sample(t);
      const e=Math.abs(skinFloor());
      if(e>maxError){maxError=e;worst=name+' '+t}
      n++;
      check(e<.006,type+' inter-key floor: '+name+' '+e);
    }
    check(drift<.0001,type+' discontinuity '+drift);
    applyFrame(c,idle);
    const air=type==='pico'?'Lift off':'Jump';
    poseRig(c,posesFor(c)[air]);const clearance=skinFloor();
    check(Math.abs(clearance-(type==='pico'?.18:.29))<.013,type+' lost airborne clearance '+clearance);
    applyFrame(c,idle);
    const pose=posesFor(c)[type==='pico'?'Cruise':'Crouch'];
    poseRig(c,pose); const initial=c.offset;
    c.group.position.set(-.51,1.2,.9);
    c.group.rotation.set(.12,.45,-.15);
    c.group.scale.set(1.7,.8,1.3);
    poseRig(c,pose);
    check(Math.abs(initial-c.offset)<.00001,type+' scene transform changed local grounding');
    report[type]={samples:n,maxClassicAngleDeg:+T.MathUtils.radToDeg(maxAngle).toFixed(5),maxClassicKeys:maxKeys,maxFloorError:+maxError.toFixed(5),worst,maxLocalJump:+drift.toFixed(7),clearance:+clearance.toFixed(5)};
  }
  if(failed.length)throw Error(failed.join('; '));
  return report;
}
