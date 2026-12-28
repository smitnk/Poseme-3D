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
 t.goto('https://poseme.test/?debug',wait_until='domcontentloaded')
 t.wait_for_function('window.poseme && poseme.chars.length')

 t.set_default_timeout(60000)
 t.evaluate('poseme.renderer.setPixelRatio(.7);poseme.renderer.shadowMap.enabled=false')
 for model in ['pip','pear','reed','pebble','loop','bento']:
  print('checking',model)
  print(t.evaluate('''async type=>{
   const p=poseme;await p.loadScene({chars:[]});
   const c=await p.addCharacter(type);p.select({char:c,quiet:true});p.frameScene();
   const count=c.dots.filter(d=>d.visible).length;
   if(count!==(type==='loop'?60:52)||c.artistClips.length!==7)throw Error([count,c.dots.length,c.artistClips.length]);
   p.ACTS.dots();
   const {player}=await import('./animated-import.js'),s=await import('./studio.js');
   const state=()=>JSON.stringify([Object.values(c.joints).map(j=>j.quaternion.toArray()),c.faceMesh.morphTargetInfluences]);
   for(const animation of c.artistClips){
    const clip=player(c.nativeScene,animation),states=new Set();
    for(const t of [0,.13,.25,.48,.75,.91,1]){
     clip.sample(t);states.add(state());
     if(Object.values(c.joints).some(j=>!j.matrixWorld.elements.every(Number.isFinite)))throw Error(animation.name)
    }
    if(states.size<2)throw Error(animation.name);clip.stop();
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
  t.wait_for_timeout(300)
  t.screenshot(path=model+'34.png')
  t.evaluate('poseme.ACTS.dots()')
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
   const saved=p.sceneState();await p.loadScene(saved);
   if(p.chars.length!==2||!p.chars[1].faceMesh.morphTargetInfluences.some(Boolean))throw Error('Scene');
  }''')
  print('PASS',model)
 assert not errors
 b.close()
