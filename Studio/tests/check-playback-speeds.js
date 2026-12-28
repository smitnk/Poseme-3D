// The speed button must never offer a duration that changes on saving.
async () => {
  const p=window.poseme,s=await import('./studio.js');
  const {actionStore}=await import('./action-file.js');
  const errors=[],result={};
  const check=(ok,msg)=>{if(!ok)errors.push(msg);};
  const tap=label=>{
    const b=[...document.querySelectorAll('#panel button')].find(b=>b.textContent===label);
    if(!b||b.disabled)throw Error('Missing button: '+label);
    b.click();
  };
  await p.loadScene({chars:[]});
  const c=await p.addCharacter('mallow');
  p.select({char:c,quiet:true});p.renderPanel('actions');tap('Saved');
  const frames=[s.captureFrame(c)];
  s.expression(c,'Happy');frames.push(s.captureFrame(c));
  for(const [seconds,expected] of [
    [.1,[1,.5]], [.14,[1,.5]], [.15,[1,.5,1.5]], [.19,[1,.5,1.5]],
    [.2,[1,.5,1.5,2]], [2,[1,.5,1.5,2]], [60,[1,.5,1.5,2]],
    [60.01,[1,1.5,2]], [120,[1,1.5,2]]
  ]){
    p.preview(s.newAction(c.type,'Test speed '+seconds,frames,seconds));
    tap('Pause');
    const m=p.getMotion(),rates=result[seconds]=[];
    do {
      rates.push(m.speed);
      tap(m.speed+'×');
    } while(m.speed!==1 && rates.length<5);
    check(m.speed===1 && String(rates)===String(expected),seconds+' s cycle: '+rates+' expected '+expected);
    if([.1,.15,2,120].includes(seconds)){
      for(let i=1;i<expected.length;i++)tap(m.speed+'×');
      const time=m.clip.duration/m.speed;
      tap('Save action');
      for(let i=0;i<300 && p.getMotion();i++)await new Promise(r=>setTimeout(r,20));
      const saved=(await actionStore('list')).find(row=>row.data.name===m.name);
      if(!saved)throw Error('Save failed: '+m.name);
      check(Math.abs(saved.data.duration-time)<1e-10,m.name+' '+time+' s became '+saved.data.duration+' s');
      tap('Play');tap('Pause');
      check(p.getMotion().speed===1 && p.getMotion().clip.duration===saved.data.duration,'saved replay speed');
      tap('1×');tap('Cancel');
      await actionStore('delete',saved.id);
    } else tap('Cancel');
  }
  p.closePanel();
  if(errors.length)throw Error(errors.join('\n'));
  return result;
}
