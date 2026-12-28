from playwright.sync_api import sync_playwright
import os
from pathlib import Path
from urllib.parse import urlparse
web=Path(__file__).resolve().parents[1]/'app/src/main/assets/web'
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
 t.on('console',lambda msg: print(msg.text[:150]) if msg.type=='error' else None)
 t.goto('https://poseme.test/?debug',wait_until='domcontentloaded')
 t.wait_for_function('window.poseme && poseme.chars.length')
 t.set_default_timeout(60000)
 t.evaluate("poseme.renderer.setPixelRatio(.5);poseme.renderer.shadowMap.enabled=false")
 for name in ['Xbot','RobotExpressive','CesiumMan','Mochi-Fingers']:
  t.evaluate("async()=>{await poseme.loadScene({chars:[]});poseme.renderPanel('add')}")
  with t.expect_file_chooser() as fc:
   t.get_by_text('Import model',exact=True).first.click()
  fc.value.set_files(str(web/'models'/(name+'.glb')))
  t.get_by_text('Character (auto-rig)',exact=True).click()
  t.wait_for_function('poseme.chars.length && poseme.getSel()?.char===poseme.chars[0]')
  print(name,t.evaluate("""()=>{
   const c=poseme.chars[0],bones=new Set(),skins=[];
   c.nativeScene.traverse(o=>{if(o.isBone)bones.add(o);if(o.isSkinnedMesh)skins.push(o)});
   if(!bones.size||c.dots.length!==bones.size||new Set(c.dots.map(d=>d.parent)).size!==bones.size||
      !c.dots.every(d=>d.visible&&d.parent===d.userData.joint&&bones.has(d.parent))||
      !skins.every(m=>m.skeleton.bones.every(b=>bones.has(b))))throw Error('incomplete registration');
   return [bones.size,skins.length,poseme.IMPORTS[c.type].root.animations.length]
  }"""))
  t.evaluate("poseme.renderPanel('joints')")
  picker=t.get_by_label('Original bones',exact=True)
  picker.select_option(t.evaluate("poseme.chars[0].nativeKeys.get(poseme.chars[0].joints.UpperArmL)"))
  q='poseme.chars[0].joints.UpperArmL.quaternion.toArray()'
  original=t.evaluate(q)
  t.locator('#panel input[type=range]').first.evaluate("e=>{e.value=27;e.dispatchEvent(new Event('input'))}")
  assert t.evaluate(q)!=original
  t.evaluate("poseme.applyPreset(poseme.chars[0],'Wave')")
  t.evaluate("poseme.closePanel();poseme.renderPanel('actions')")
  if t.evaluate("poseme.IMPORTS[poseme.chars[0].type].root.animations.length"):
   t.locator('#panel').get_by_text('Play',exact=True).first.click()
   t.wait_for_function('poseme.getMotion()?.native && poseme.getMotion().t>0')
   t.evaluate("poseme.finishMotion(false)")
  t.evaluate("poseme.closePanel()")
  state="JSON.stringify(poseme.sceneState().chars)"
  before=t.evaluate(state)
  t.get_by_text('Edit rig',exact=True).first.click()
  t.locator('#panel').get_by_text('Close',exact=True).click()
  assert before==t.evaluate(state)
  assert t.evaluate("poseme.chars[0].dots.every(d=>d.visible)")
  for expected in [False,True]:
   t.evaluate('poseme.ACTS.dots()')
   assert t.evaluate('v=>poseme.chars[0].dots.every(d=>d.visible===v)',expected)
  print('PASS',name)
 assert not errors
 b.close()
