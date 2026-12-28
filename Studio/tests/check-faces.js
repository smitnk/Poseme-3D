// Exercise the catalog, rig transforms, action keys, and UI (not just labels).
async () => {
  const p=window.poseme,s=await import('./studio.js'),e=await import('./biscuit-eyes.js');
  const assert=(yes,what)=>{if(!yes)throw Error(what)};
  assert(s.expressions.length===116,'Expected 16 old and 100 new facial presets; got '+s.expressions.length);
  const summary={};
  for(const type of ['biscuit','mallow','pico','mochi']) {
    await p.loadScene({chars:[]});
    const c=await p.addCharacter(type);
    p.select({char:c,quiet:true});
    const names=e.faceOptions(c)??s.expressions;
    assert(names.length>=20,type+' insufficient options');
    const snapshot=()=>JSON.stringify(Object.entries(c.joints).filter(([k])=>s.region(k)!=='Face')
      .map(([,j])=>[j.quaternion.toArray(),j.scale.toArray()]));
    s.expression(c,'Neutral');
    const body=snapshot(),found=new Map(),all=[];
    const signature=()=>JSON.stringify((c.eyes?c.eyes.meshes[0].morphTargetInfluences:
      Object.entries(c.joints).filter(([k])=>s.region(k)==='Face')
      .flatMap(([,j])=>[...j.quaternion.toArray(),...j.scale.toArray()])).map(v=>+v.toFixed(4)));
    p.renderPanel('face');
    const cards=[...document.querySelectorAll('#panel .face-grid .library-card')];
    assert(cards.length===names.length,type+' missing face buttons');
    for(const name of names) {
      const card=cards.find(el=>el.getAttribute('aria-label')===name);
      assert(card,type+' no card for '+name);
      s.expression(c,name);
      const q=signature();
      assert(snapshot()===body,type+' changed body '+name);
      assert(!found.has(q),type+' duplicate '+name+' vs '+found.get(q));
      found.set(q,name);
      all.push(s.captureFrame(c));
      assert(s.validAction(c,s.newAction(type,'Face test',[all[0],all.at(-1)])),type+' invalid '+name);
    }
    const term=type==='biscuit'?'Blink':'frustration';
    const input=document.querySelector('#panel .library-search');
    input.value=term;
    input.dispatchEvent(new Event('input'));
    const result=document.querySelector('#panel .face-grid .library-card');
    assert(result,type+' failed search for '+term);
    result.click();
    assert(found.get(signature())===result.getAttribute('aria-label'),type+' failed choose');
    const st=JSON.parse(JSON.stringify(p.sceneState()));
    await p.loadScene(st);
    const loaded=s.captureFrame(p.chars[0]);
    assert(JSON.stringify(loaded)===JSON.stringify(s.captureFrame(c)),type+' face scene roundtrip');
    summary[type]={unique:found.size,search:result.getAttribute('aria-label')};
    p.closePanel();
  }
  return summary;
}
