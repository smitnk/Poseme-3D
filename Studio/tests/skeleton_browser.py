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
 print('loaded')
 t.evaluate("""async()=>{
 const p=poseme;await p.loadScene({chars:[]});
 const bytes=await (await fetch('models/Xbot.glb')).arrayBuffer();
 const type=await p.importModel(new File([bytes],'RunnerTest.glb'));
 const c=await p.addCharacter(type);c.group.rotation.y=.55;
 p.select({char:c,quiet:true});p.frameScene();p.renderPanel('joints')
 }""")
 print('imported')
 assert not t.locator('.pad-entry').count()
 assert not t.get_by_text('Open Pose Pad',exact=True).count()
 assert not t.get_by_text('Touch',exact=True).count()
 state='JSON.stringify(poseme.sceneState().chars)'
 before=t.evaluate(state)
 def edit():
  t.locator('#sel').get_by_text('Pose skeleton',exact=True).click()
  t.locator('[aria-label="Body part"]').select_option('HandL')
  handle=t.locator('[data-part="HandL"]')
  t.wait_for_timeout(350)
  start=handle.get_attribute('transform')
  wheel=t.locator('.pad-wheel').first.bounding_box()
  x,y=wheel['x']+wheel['width']/2,wheel['y']+wheel['height']/2
  t.mouse.move(x,y);t.mouse.down();t.mouse.move(x-19,y-25);t.wait_for_timeout(550);t.mouse.up()
  t.wait_for_timeout(300)
  assert t.locator('.pad-wheel').first.is_visible()
  assert handle.get_attribute('transform')!=start
 edit()
 t.screenshot(path='proxy32.png')
 assert t.evaluate(state)==before
 t.locator('[aria-label="Cancel skeleton"]').click()
 assert t.evaluate(state)==before
 print('cancel passed')
 edit()
 t.locator('.pad-done').click()
 assert t.evaluate(state)!=before
 assert abs(t.evaluate('poseme.chars[0].group.rotation.y')-.55)<.00001
 t.evaluate('poseme.undo()')
 assert t.evaluate(state)==before
 print('apply and undo passed')
 t.evaluate("""async()=>{const p=poseme,c=await p.addCharacter('mochi');p.select({char:c,quiet:true});p.frameScene()}""")
 before=t.evaluate(state)
 t.locator('#sel').get_by_text('Apply saved pose',exact=True).click()
 assert t.evaluate(state)!=before
 print('reuse passed')
 t.set_viewport_size({'width':375,'height':780})
 t.evaluate("poseme.renderPanel('add')")
 t.locator('#panel').get_by_text('Pose skeleton',exact=True).click()
 t.wait_for_timeout(500)
 t.screenshot(path='portrait32.png')
 state_before=t.evaluate(state)
 t.get_by_label('Touch only',exact=True).click()
 handle=t.locator('[data-part="HandR"]')
 pos=handle.bounding_box()
 x,y=pos['x']+pos['width']/2,pos['y']+pos['height']/2
 start=handle.get_attribute('transform')
 t.mouse.move(x,y);t.mouse.down();t.mouse.move(x-30,y-65,steps=5);t.mouse.up()
 t.wait_for_timeout(450)
 assert handle.get_attribute('transform')!=start
 print('direct drag passed')
 t.locator('.pad-done').click()
 assert t.evaluate(state)==state_before
 print('standalone saved')
 assert not errors
 b.close()
