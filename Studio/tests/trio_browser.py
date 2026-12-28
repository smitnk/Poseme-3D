from playwright.sync_api import sync_playwright
import os
from pathlib import Path
from urllib.parse import urlparse
web=Path(__file__).resolve().parents[1]/'app/src/main/assets/web'
web=Path(os.environ.get("POSEME_WEB",web)).resolve()
def serve(route):
 path=urlparse(route.request.url).path.lstrip('/') or 'index.html'
 f=(web/path).resolve()
 if not f.is_relative_to(web) or not f.is_file(): return route.abort()
 route.fulfill(path=f)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--disable-extensions','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 t=b.new_page(viewport={'width':750,'height':390},has_touch=True)
 t.route('**/*',serve)
 errors=[]
 t.on('pageerror',lambda e: (print(e), errors.append(e)))
 t.on('console',lambda msg: print(msg.text[:150]) if msg.type=='error' or 'Binding' in msg.text else None)
 t.set_default_timeout(120000)
 t.goto('https://poseme.test/?debug',wait_until='domcontentloaded')
 t.wait_for_function('window.poseme && poseme.chars.length')

 t.set_default_timeout(60000)
 t.evaluate('poseme.renderer.setPixelRatio(.7)')
 for model in ['aria','iris','puff']:
  print('checking',model)
  t.evaluate('async ()=>{await poseme.loadScene({chars:[]});poseme.renderPanel("add")}')
  card=t.locator('.featured .card').filter(has_text=model.capitalize())
  assert card.count()==1
  card.click()
  t.wait_for_function("type=>poseme.chars[0]?.type===type",arg=model)
  print(t.evaluate('''async type=>{
   const p=poseme,c=p.chars[0];
   if(p.getSel()?.char!==c)throw Error('Cast selection');
   const count=c.dots.filter(d=>d.visible).length;
   if(count!==(type==='aria'?56:52))throw Error([count,c.dots.length,c.artistClips.length]);
   p.ACTS.dots();
   const {player}=await import('./animated-import.js'),s=await import('./studio.js');
   const state=()=>JSON.stringify([Object.values(c.joints).map(j=>j.quaternion.toArray()),c.faceMesh.morphTargetInfluences]);
   if(c.artistClips.length!==7)throw Error('missing tracks');
   for(const animation of c.artistClips){
    const clip=player(c.nativeScene,animation),states=new Set();
    for(const t of [0,.13,.25,.48,.75,.91,1]){
     clip.sample(t);states.add(state());
     if(Object.values(c.joints).some(j=>!j.matrixWorld.elements.every(Number.isFinite)))throw Error(animation.name)
    }
    if(states.size<2)throw Error(animation.name);clip.stop();
   }
   if(type==='aria'){
    const pony=c.joints.Pony02,tip=c.joints.Pony04;
    const a=tip.getWorldPosition(new p.THREE.Vector3());
    pony.rotateX(.28);p.applyPreset(c,'Wave');
    if(a.distanceTo(tip.getWorldPosition(new p.THREE.Vector3()))<.02||pony.quaternion.angleTo(pony.userData.rest)<.25)throw Error('pony articulation');
   }
   for(const name of ['HandL','HandR','FootL','FootR']){
    const b=c.joints[name],start=b.getWorldPosition(new p.THREE.Vector3());
    const target=start.clone().add(new p.THREE.Vector3(0,.06,.08));
    p.solveIK(p.ikChainFor(c,b),target);
    if(!(b.getWorldPosition(new p.THREE.Vector3()).distanceTo(target)<.1))throw Error(name+' IK');
   }
   p.select({char:c,joint:c.joints.ForearmL});
   if(p.tc.object!==c.joints.ForearmL||p.tc.getMode()!=='rotate')throw Error('FK');
   await p.startRigEdit(c);p.closePanel();
   if(c.dots.filter(d=>d.visible).length!==count)throw Error('rig');
   p.ACTS.dots();
   s.grip(c,'Open');const a=state();s.grip(c,'Fist');if(a===state())throw Error('grip');
   p.applyPreset(c,'Wave');s.expression(c,'Smile');
   if(!c.faceMesh.morphTargetInfluences.some(Boolean))throw Error('smile');
   p.renderer.render(p.scene,p.camera);if(p.renderer.getContext().getError())throw Error('GL');
   return [count,c.artistClips.map(a=>a.name)]
  }''',model))
  t.evaluate('poseme.requestRender()'); t.wait_for_timeout(500)
  t.screenshot(path=model+'36.png')
  print(t.evaluate("""async ()=>{
    const p=poseme,c=p.chars[0],s=await import('./studio.js'),{moods}=await import('./actor-faces.js');
    const talk=s.makeClip(c,'Introduce');
    talk.sample(.5);p.renderer.render(p.scene,p.camera);
    if(!Object.values(c.joints).every(j=>j.matrixWorld.elements.every(Number.isFinite)))throw Error('conversation');
    p.renderPanel('face');[...document.querySelectorAll('.face-workshop button')].find(b=>b.textContent==='Original').click();
    const names=Array.from(document.querySelectorAll('.face-grid .library-card'),x=>x.ariaLabel);
    if(names.slice(0,9).join()!=moods.join())throw Error(names.slice(0,9));
    for(const [i,n] of moods.entries()){
      document.querySelector('.face-grid button[aria-label="'+n+'"]').click();
      const w=c.faceMesh.morphTargetInfluences;
      if(w[i]!==1||w.reduce((a,b)=>a+b)!==1||!c.holdFace)throw Error(n);
      const clip=s.makeClip(c,'Walk'),states=new Set();
      for(const t of [0,.21,.45,.7]){
        clip.sample(t);states.add(c.joints.ThighL.quaternion.toArray().join());
        if(w[i]!==1)throw Error('moving '+n);
      }
      if(states.size<2)throw Error('frozen '+n);
      p.renderer.render(p.scene,p.camera);
      if(p.renderer.getContext().getError())throw Error('GL '+n);
    }
    p.closePanel();
    const saved=p.sceneState();await p.loadScene(saved);
    if(p.chars[0].faceMesh.morphTargetInfluences[8]!==1)throw Error('reload');
    p.select({char:p.chars[0],quiet:true});
    p.resetPose(p.chars[0]);if(p.chars[0].faceMesh.morphTargetInfluences[0]!==1)throw Error('reset');
    if(!p.chars[0].dots[0].visible)p.ACTS.dots();
    return '9 static and moving faces';
  }"""))
  t.get_by_text('Pose Pad',exact=True).first.click()
  t.locator('[aria-label="Body part"]').select_option('HandL')
  wheel=t.locator('.pad-wheel').first.bounding_box()
  x,y=wheel['x']+wheel['width']/2,wheel['y']+wheel['height']/2
  hand='poseme.chars[0].joints.HandL.getWorldPosition(new poseme.THREE.Vector3()).toArray()'
  a=t.evaluate(hand)
  t.mouse.move(x,y);t.mouse.down();t.mouse.move(x-22,y-19);t.wait_for_timeout(450);t.mouse.up()
  t.locator('.pad-done').click()
  assert t.evaluate(hand)!=a
  for kind in ['poses','actions']:
   t.evaluate('k=>poseme.renderPanel(k)',kind)
   print(t.locator('.library-count').text_content())
   t.locator('.library-search').fill('Hello' if kind=='actions' else 'Idle')
   t.locator('.library-card').first.click()
  t.wait_for_function('poseme.getMotion()?.playing')
  t.evaluate('poseme.finishMotion(false);poseme.closePanel()')
  t.evaluate('''async ()=>{
   const p=poseme,c=p.chars[0];p.mirror(c);c.squash=1.05;p.applyStretch(c);
   const s=await import('./studio.js');s.expression(c,'Smile');await p.ACTS.dup();
   if(p.chars.length!==2||p.chars[1].joints.HandL===c.joints.HandL)throw Error('Duplicate');
   s.expression(c,'Angry');
   if(p.chars[1].faceMesh.morphTargetInfluences[3])throw Error('shared');
   const saved=p.sceneState();await p.loadScene(saved);
   if(p.chars.length!==2||!p.chars[1].faceMesh.morphTargetInfluences.some(Boolean))throw Error('Scene');
  }''')
  print('PASS',model)
 assert not errors
 b.close()
