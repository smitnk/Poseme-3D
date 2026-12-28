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
 for model in ['xbot','chibi','robot','import']:
  print('checking',model)
  print(t.evaluate("""async type=>{
   const p=poseme; await p.loadScene({chars:[]});
   if(type==='import'){
    const bytes=await (await fetch('models/Xbot.glb')).arrayBuffer();
    type=await p.importModel(new File([bytes],'Demo.glb'));
   }
   const c=await p.addCharacter(type);p.select({char:c,quiet:true});p.frameScene();
   return [c.type,c.studio];
  }""",model))
  if model=='import':
   assert not t.locator('.pad-entry').count()
   t.locator('#sel').get_by_text('Pose skeleton',exact=True).click()
  else:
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
  print('PASS',model)
 assert not errors
 b.close()
