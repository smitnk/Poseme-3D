// Decoupled acceptance: validate the actual, loaded editor, not just motion-pack output.
async ({baseline,v22,allNewExports=false}) => {
  const p=window.poseme,s=await import('./studio.js');
  const {animatedGLB,actionStore}=await import('./action-file.js');
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const {catalog,shared}=await import('./catalog.js');
  const {motionReactions:oldPack}=await import('./motion-reactions.js');
  const {release24,release25}=await import('./catalog.js');
  const motionReactions=[...oldPack,...release24,...release25];
  const {faceOptions}=await import('./biscuit-eyes.js');
  const report={types:{},issues:[],failures:[]};
  const issue=(type,name,what)=>report.issues.push([type,name,what]);
  const check=(value,description)=>{if(!value)throw Error(description)};
  const rounded=(n)=>Math.round(n*1000);
  function signature(frame) {
    const values=[rounded(frame.y),...(frame.eyes||[]).map(rounded)];
    for(const q of Object.values(frame.joints)){
      const sign=q[3]<0?-1:1;
      values.push(rounded(sign*q[0]),rounded(sign*q[1]),rounded(sign*q[2]),rounded(sign*q[3]),rounded(q[4]),rounded(q[5]))
    }
    return values.join(',');
  }
  const unique=(map,item,type,name,kind)=>{
    if(map.has(item)) issue(type,name,kind+' equivalent to '+map.get(item));
    else map.set(item,name)
  };
  const types=Object.keys(s.cast);
  const all22=(type,kind)=>kind==='faces'
    ? v22.faces[type==='biscuit'?'biscuit':'jointed']
    : [...v22.common[kind],...v22.extras[type][kind]];
  check(types.length===4 && Object.keys(v22.extras).every(t=>types.includes(t)),'cast regression');
  check(v22.selected.length===150 && shared.length===v22.selected.length+motionReactions.length,
    '2.2 source selection or new pack missing');
  check(oldPack.length===16 && release24.length===104 && release25.length===54,'2.3 reaction manifest count');
  for(const type of types) {
    await p.loadScene({chars:[]});
    const c=await p.addCharacter(type);p.select({char:c,quiet:true});
    const joints=Object.values(c.joints), idle=s.captureFrame(c);
    const poses=p.posesFor(c),actions=p.actionsFor(c), pack=catalog(c);
    const data={names:{poses:Object.keys(poses),actions:Object.keys(actions),faces:faceOptions(c)??s.expressions},bones:joints.length,posesChecked:0,actionsChecked:0,checkedFrames:0,animatedGLB:[]};
    report.types[type]=data;
    data.pairsChecked=0; data.actionKeys=0;
    data.added={};
    for(const kind of ['poses','actions','faces']) {
      const old=all22(type,kind), names=data.names[kind];
      const dropped=old.filter(n=>!names.includes(n));
      if (dropped.length) errorsForType('lost 2.2 '+kind+': '+dropped.join(', '));
      const added=names.filter(n=>!old.includes(n));
      data.added[kind]=added.length;
      if(kind!=='faces') {
        const expected=motionReactions.map(entry=>kind==='poses'?entry.poseName:entry.name);
        if(!expected.every(n=>added.includes(n))) errorsForType('new '+kind+' missing or hidden by legacy names');
      }
    }
    function errorsForType(reason) { report.failures.push([type,'2.2 regression',reason]); }
    const posesByName=new Map();
    const validate=()=>{
      c.group.updateMatrixWorld(true);
      for (const b of joints) {
        check(Math.abs(b.quaternion.length()-1)<1e-4,'rotation '+b.name);
        check(b.matrixWorld.elements.every(Number.isFinite),'nonfinite '+b.name);
        check(b.scale.x>0 && b.scale.y>0 && b.scale.z>0,'scale '+b.name);
      }
      data.checkedFrames++;
    };
    const poseMap=new Map(),actionMap=new Map();
    const errors=(name,error)=>report.failures.push([type,name,error.message]);
    const newActions=data.names.actions.filter(n=>!baseline?.[type]?.actions.includes(n));
    for (const name of data.names.poses) {
      try{
        s.applyFrame(c,idle);
        p.applyPreset(c,name);
        validate();
        const poseSignature=signature(s.captureFrame(c));
        unique(poseMap,poseSignature,type,name,'pose');
        posesByName.set(name,poseSignature);
        data.posesChecked++
      } catch(e){errors(name,e)}
    }
    for (const name of data.names.actions) {
      try{
        s.applyFrame(c,idle);
        const clip=s.makeClip(c,name);
        check(s.validAction(c,clip.data),'invalid action');
        check(signature(s.captureFrame(c))===signature(idle),'preview mutated start pose before sampling');
        const keys=clip.data.frames.map(signature);
        data.actionKeys+=keys.length;
        const entry=pack.byName[name];
        if(entry) {
          check(keys[entry.poseIndex*(entry.acting?8:1)]===posesByName.get(entry.poseName),
            'preset does not match action key '+entry.poseIndex+' for '+entry.poseName);
          data.pairsChecked++;
        }
        const keySet=new Set(keys);
        if (keySet.size<2) issue(type,name,'static keys');
        const curve=[];
        for(let i=0;i<=12;i++) {
          clip.sample(i/12);
          validate();
          curve.push(signature(s.captureFrame(c)));
        }
        if(new Set(curve).size<=2) issue(type,name,'12-sample static');
        unique(actionMap,curve.join(';'),type,name,'movement');
        if (clip.data.loop && curve[0]!==curve.at(-1)) issue(type,name,'does not loop');
        data.actionsChecked++;
      }catch(e){errors(name,e)}
    }
    data.distinctPoses=poseMap.size;data.distinctActions=actionMap.size;
    check(data.pairsChecked===pack.entries.length,type+' imported pairs missing');
    const releaseNames=motionReactions.map(x=>x.name);
    const addedExports=allNewExports?releaseNames:[releaseNames[0],releaseNames.at(-1)];
    const sampleNames=[...new Set([newActions[0],newActions.at(-1),'Hello','Stomach hit reaction',
      'Limp on the left','Cry','Triumphant strut','Wink and wave','Count off two points','Sleep on right side','Angry charge','Belly laugh',release25[0].name,release25[25].name,...addedExports].filter(n=>n&&n in actions))];
    for (const name of sampleNames) {
      try{
        s.applyFrame(c,idle);
        const clip=s.makeClip(c,name);
        const value={...clip.data,name:'QA-'+type+'-'+name.slice(0,31)};
        const id=await actionStore('add',value);
        const saved=(await actionStore('list')).find(t=>t.id===id);
        check(JSON.stringify(saved.data)===JSON.stringify(value),'IndexedDB save mismatch');
        await actionStore('delete',id);
        const result=await animatedGLB(c,saved.data);
        const parsed=await new GLTFLoader().parseAsync(result.buffer,'');
        check(parsed.animations.length===1,'animation missing');
        const source=pack.byName[name]?.source;
        if (source?.startsWith('100STYLE/')) {
          const credit=parsed.parser.json.animations[0].extras?.posemeAttribution;
          check(credit?.author==='Ian Mason' && credit?.license==='https://creativecommons.org/licenses/by/4.0/' &&
            credit?.track===source.split('/')[1] && credit.source===source &&
            saved.data.motionAttribution?.author==='Ian Mason' &&
            saved.data.motionAttribution?.source===source,'missing 100STYLE attribution');
        }
        const mixer=new p.THREE.AnimationMixer(parsed.scene);
        const anim=mixer.clipAction(parsed.animations[0]);
        anim.clampWhenFinished=true;anim.setLoop(p.THREE.LoopOnce,1);anim.play();
        const indices=parsed.parser.json.skins[0].joints;
        const glbBones=await Promise.all(indices.map(i=>parsed.parser.getDependency('node',i)));
        const sceneBones=[];
        c.group.traverse(o=>{if (!sceneBones.length&&o.isSkinnedMesh)sceneBones.push(...o.skeleton.bones)});
        check(sceneBones.length===glbBones.length && glbBones.length===joints.length,'bone count mismatch '+glbBones.length);
        const stats={name,bytes:result.byteLength,maxAngle:0,maxPosition:0,maxScale:0};
        if (source?.startsWith('100STYLE/')) stats.credit=source;
        const eyes=[];
        if (c.eyes && clip.data.frames.some(frame=>frame.eyes?.some(v=>v!==1))) {
          parsed.scene.traverse(mesh=>{if(mesh.isSkinnedMesh && mesh.morphTargetInfluences?.length===4) eyes.push(mesh);});
          check(eyes.length>=c.eyes.meshes.length,'missing eyelid tracks');
          stats.maxLidError=0;
        }
        for(const f of [0,.071,.25,.45,.67,.85,.986,1]){
          mixer.setTime(f*clip.duration);
          clip.sample(f);
          if(eyes.length) for(const mesh of eyes){
            mesh.morphTargetInfluences.forEach((v,i)=>{
              stats.maxLidError=Math.max(stats.maxLidError,Math.abs(v-c.eyes.meshes[0].morphTargetInfluences[i]));
            });
          }
          glbBones.forEach((b,i)=>{
            const og=sceneBones[i];
            stats.maxAngle=Math.max(stats.maxAngle,b.quaternion.angleTo(og.quaternion));
            stats.maxPosition=Math.max(stats.maxPosition,b.position.distanceTo(og.position));
            stats.maxScale=Math.max(stats.maxScale,b.scale.distanceTo(og.scale));
          });
        }
        data.animatedGLB.push(stats);
        if(eyes.length) check(stats.maxLidError<.002,'eyelid animation drift '+stats.maxLidError);
        check(stats.maxAngle<.04&&stats.maxPosition<.02&&stats.maxScale<.025,'High GLB playback drift '+JSON.stringify(stats));
      } catch(e){errors(name,e)}
    }
    s.applyFrame(c,idle);
  }
  if(baseline){

    for (const key of ['poses','actions']) {
      const names=(type)=>report.types[type].names[key];
      const shared=names(types[0]).filter(n=>types.every(t=>names(t).includes(n)&&!baseline[t]?.[key].includes(n)));
      const old=Object.keys(baseline).flatMap(t=>baseline[t][key].filter(n=>!names(t).includes(n)).map(n=>t+'→'+n));
      const picoOnly=names('pico').filter(n=>!baseline.pico[key].includes(n)&&types.every(t=>t==='pico'||!names(t).includes(n)));
      const added23=names(types[0]).filter(n=>types.every(t=>names(t).includes(n)&&!all22(t,key).includes(n)));
      report[key]={sharedNew:shared.length,sharedSince22:added23,picoOnly,missingLegacy:old};
      if(shared.length!==v22.selected.length+motionReactions.length || added23.length!==motionReactions.length ||
         picoOnly.length!==10 || old.length) report.failures.push(['all',key,'Wrong shared or Pico count, or missing legacy entries']);
    }
  }
  return report;
}
