// Exercise the action format and check playback in a separate glTF scene.
async () => {
  const p=window.poseme;
  const s=await import('./studio.js');
  const {animatedGLB}=await import('./action-file.js');
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const report=[];
  for(const type of ['mallow','pico','mochi']) {
    await p.loadScene({chars:[]});
    const c=await p.addCharacter(type);
    const faces=new Set();
    for (const name of s.expressions) {
      s.expression(c,name);
      faces.add(JSON.stringify(s.captureFrame(c)));
    }
    check(faces.size===s.expressions.length && faces.size===116,'indistinguishable facial controls on '+type);
    s.expression(c,'Wink L');
    p.mirror(c);
    check(c.joints.EyeR.scale.z<.2 && c.joints.EyeL.scale.z>.9,'mirrored eyelids');
    s.grip(c,'Fist','Right');
    const a=s.captureFrame(c);
    s.expression(c,'Surprised');
    s.grip(c,'Point','Right');
    s.poseRig(c,s.posesFor(c)[type==='pico'?'Lift off':'Jump']);
    const b=s.captureFrame(c);
    const data=s.newAction(type,'Testing '+type,[a,b],2.5,'smooth',false);
    const copy=JSON.parse(JSON.stringify(data));
    check(s.validAction(c,copy),'action round trip');
    check(!s.validAction(c,{...data,frames:[a,{joints:{},y:0}]}),'incomplete rig');
    check(!s.validAction(c,{...data,type:'unknown'}),'wrong character');
    check(!s.validAction(c,{...data,duration:0}),'zero duration');
    const result=await animatedGLB(c,copy);
    const file=await new GLTFLoader().parseAsync(result.buffer,'');
    check(file.animations.length===1 && file.animations[0].duration===2.5,'missing animation');
    const mixer=new p.THREE.AnimationMixer(file.scene);
    const action=mixer.clipAction(file.animations[0]);
    action.clampWhenFinished=true; action.setLoop(p.THREE.LoopOnce,1); action.play();
    const original=s.makeClip(c,data);
    for (const fraction of [0,.25,.5,.75,1]) {
      mixer.setTime(2.5*fraction);
      original.sample(fraction);
      for(const [name,joint] of Object.entries(c.joints)){
        const loaded=file.scene.getObjectByName(name);
        check(loaded?.isBone,'missing bone '+name);
        check(loaded.quaternion.angleTo(joint.quaternion)<.002,type+' rotation '+name);
        check(loaded.scale.distanceTo(joint.scale)<1e-4,type+' scale '+name);
        check(loaded.position.distanceTo(joint.position)<1e-4,type+' position '+name);
      }
    }
    report.push([type,faces.size,result.length]);
  }
  return report;
}
