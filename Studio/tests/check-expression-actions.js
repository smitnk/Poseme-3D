// Run via Playwright's page.evaluate on the embedded editor in ?debug mode.
async () => {
  const p=window.poseme;
  const s=await import('./studio.js');
  const {actionStore,animatedGLB}=await import('./action-file.js');
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const errors=[], report={};
  const get=selector=>document.querySelector(selector);
  const chosen=()=>get('#panel .chosen')?.getAttribute('aria-label');
  const tap=label=>{
    const btn=[...document.querySelectorAll('#panel button,#sel button')].find(b=>
      b.getAttribute('aria-label')===label || b.textContent===label);
    if(!btn || btn.disabled) throw Error('Missing control: '+label);
    btn.click();
  };
  const set=(selector,value,event='input')=>{
    const field=get('#panel '+selector);
    field.value=value; field.dispatchEvent(new Event(event));
  };
  const open=panel=>{
    p.renderPanel(panel);
    if(get('#panel .library-search')){
      set('.library-search',''); set('.library-filter','','change');
    }
  };
  const eye=(c,i)=>c.eyes?.values[i]??c.joints[i?'EyeR':'EyeL'].userData.lid;
  const close=(a,b)=>Math.abs(a-b)<1e-4;
  for(const type of ['mallow','mochi','pico','biscuit']){
    const check=(ok,message)=>{if(!ok) errors.push(type+': '+message);};
    await p.loadScene({chars:[]});
    const c=await p.addCharacter(type);
    p.select({char:c,quiet:true});
    open('face'); tap('Blink');
    const shut=eye(c,0);
    open('actions'); tap('Presets'); tap('Blink twice'); tap('Pause');
    const frames=[0,.25,.375,.625,1], expected=[1,shut,1,shut,1];
    function checkBlinks(where,read) {
      const pairs=frames.map(read);
      check(pairs.every(([l,r],i)=>close(l,expected[i])&&close(r,expected[i])),where+' '+JSON.stringify(pairs));
      return pairs;
    }
    report[type]=checkBlinks('preview',t=>{set('#scrub',t);return [eye(c,0),eye(c,1)];});
    tap('Cancel');
    check(eye(c,0)===shut && eye(c,1)===shut,'Cancel did not restore the closed eyes');
    open('face'); check(chosen()==='Blink','Cancel lost active face');
    open('actions'); tap('Blink twice'); tap('Pause');
    set('.action-name','Blink QA '+type);tap('Save action');
    for(let i=0;i<200 && !get('#panel .take-title');i++)await new Promise(r=>setTimeout(r,20));
    const saved=(await actionStore('list')).find(r=>r.data.name==='Blink QA '+type);
    if(!saved) throw Error('Failed to save '+type);
    const copy=JSON.parse(JSON.stringify(saved.data));
    check(s.validAction(c,copy),'JSON round trip');
    tap('Play'); tap('Pause');
    checkBlinks('saved replay',t=>{set('#scrub',t);return [eye(c,0),eye(c,1)];});
    tap('Cancel');
    const bytes=await animatedGLB(c,copy);
    const loaded=await new GLTFLoader().parseAsync(bytes.buffer,'');
    const mixer=new p.THREE.AnimationMixer(loaded.scene);
    const action=mixer.clipAction(loaded.animations[0]);
    action.clampWhenFinished=true; action.setLoop(p.THREE.LoopOnce,1); action.play();
    let mesh;
    loaded.scene.traverse(o=>{if(o.morphTargetDictionary?.Blink_L!==undefined)mesh=o;});
    checkBlinks('exported GLB',t=>{
      mixer.setTime(t*copy.duration);
      if(c.eyes) return ['Blink_L','Blink_R'].map(key=>1-mesh.morphTargetInfluences[mesh.morphTargetDictionary[key]]);
      return ['EyeL','EyeR'].map(key=>loaded.scene.getObjectByName(key).scale.z/c.joints[key].userData.restScale.z);
    });
    await actionStore('delete',saved.id);
    tap('Presets');
    open('face'); tap('Wink R');
    open('actions'); tap('Wink and wave'); tap('Pause');
    for(const t of [0,.5,1]){
      set('#scrub',t);
      check(eye(c,0)>.95 && (t===.5 ? eye(c,1)<.15 : eye(c,1)>.95),'right wink at '+t);
    }
    tap('Cancel');
    open('face'); tap('Happy');
    const happy=s.captureFrame(c);
    const blink=s.makeClip(c,'Blink twice');
    blink.sample(.25);
    for(const [k,q] of Object.entries(happy.joints))if(s.region(k)==='Face'){
      check(c.joints[k].quaternion.angleTo(new p.THREE.Quaternion().fromArray(q))<1e-4,'blink changed '+k);
    }
    s.applyFrame(c,happy);
    set('.library-search','wink');set('.library-filter','-','change');
    tap('Wink L');tap('Mirror');
    p.renderPanel('face');
    check(eye(c,1)<.15 && chosen()!=='Wink L','stale highlight after mirror');
    check(get('#panel .library-search').value==='wink'&&get('#panel .library-filter').value==='-','lost filters after mirror');
    tap('Wink L');tap('Reset');p.renderPanel('face');
    check(chosen()!=='Wink L','stale highlight after reset');
    open('face');tap('Happy');
    open('poses');tap('Extended punch');
    check(chosen()==='Extended punch','immediate pose selection');
    p.renderPanel('face');check(chosen()==='Happy','body action cleared face');
    tap('Wink L');p.renderPanel('poses');check(chosen()==='Extended punch','face action cleared pose');
    const other=await p.addCharacter(type);
    p.select({char:other,quiet:true});
    p.renderPanel('poses');check(!chosen(),'pose copied to second character');
    p.renderPanel('face');check(!chosen(),'face copied to second character');
    p.select({char:c,quiet:true});p.renderPanel('poses');
    check(chosen()==='Extended punch','lost selection on switching back');
    tap('Reset');p.renderPanel('poses');
    check(!chosen(),'stale punch after reset');
    p.closePanel();
  }
  if(errors.length) throw Error(errors.join('\n'));
  return report;
}
