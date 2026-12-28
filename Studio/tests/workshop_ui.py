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

 t.set_viewport_size({'width':385,'height':810})
 t.evaluate("""async()=>{
 const p=poseme;await p.loadScene({chars:[]});
 const a=await p.addCharacter('aria');p.select({char:a,quiet:true});p.renderPanel('face');
 window.bank=(await import('./face-bank.js')).bank;
 window.s=await import('./studio.js');
 }""")
 cards=t.locator('.fw-grid button')
 assert cards.count()==139
 print(t.evaluate("""()=>{
 return document.querySelectorAll('.fw-grid img').length
 }"""))
 cards.nth(2).click(timeout=90000)
 t.wait_for_timeout(600)
 t.screenshot(path='editor38.png')
 def btn(name):t.locator('.face-workshop').get_by_role('button',name=name,exact=True).click(timeout=90000)
 btn('Mix')
 t.get_by_label('Left eye',exact=True).select_option(label='Heart',timeout=90000)
 t.get_by_label('Mouth',exact=True).select_option(label='Fangs')
 t.get_by_label('Right pupil X',exact=True).press('ArrowRight')
 btn('Save face')
 t.get_by_placeholder('Expression name').fill('My mix')
 btn('Save')
 btn('Reset')
 btn('My mix')
 print(t.evaluate("""async()=>{
 const p=poseme,a=p.chars[0],b=await p.addCharacter('pico');
 s.setLook(b,bank[5].v);
 const st=JSON.parse(JSON.stringify(p.sceneState()));
 await p.loadScene(st);
 const [x,y]=p.chars;
 if(x.look.l!==13||x.look.m!==12||x.look.rx!==1||y.look.m!==bank[5].v.m)throw Error('restore');
 s.setLook(x);if(x.surface.active||x.surface.hide.some(m=>!m.visible))throw Error('reset');
 return 'saved, mixed, restored, reset'
 }"""))
 assert not errors
 b.close()
