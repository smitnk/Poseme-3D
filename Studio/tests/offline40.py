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
 t.context.set_offline(True)
 errors=[]
 t.on('pageerror',lambda e: (print(e), errors.append(e)))
 t.on('console',lambda msg: print(msg.text[:150]) if msg.text.startswith('Binding') or msg.type=='error' or 'Binding' in msg.text else None)
 t.set_default_timeout(45000)
 t.goto(Path('Poseme-4.0-Offline.html').resolve().as_uri()+'?debug',wait_until='domcontentloaded')
 t.wait_for_function('window.poseme && poseme.chars.length')

 import base64
 t.set_viewport_size({'width':412,'height':870})
 t.evaluate("""async()=>{const p=poseme;await p.loadScene({chars:[]});const c=await p.addCharacter('mochi');p.select({char:c,quiet:true});p.renderer.setPixelRatio(.8);p.frameScene();p.renderPanel('hair')}""")
 def tap(n):t.get_by_role('button',name=n,exact=True).first.tap(timeout=30000)
 tap('10 · Braided cloud')
 t.locator('canvas[width="120"]').tap(position={'x':20,'y':40})
 t.get_by_label('Fit',exact=True).fill('102')
 t.wait_for_timeout(300)
 t.screenshot(path='HairUI.png')
 t.evaluate("poseme.renderPanel('lips')")
 tap('A / Ah');tap('Add frame');tap('O / Oh');tap('Add frame')
 t.get_by_label('Intensity',exact=True).fill('90')
 t.wait_for_timeout(500)
 t.screenshot(path='MouthUI.png')
 print(t.evaluate("""async()=>{
  const p=poseme,st=JSON.parse(JSON.stringify(p.sceneState()));await p.loadScene(st);
  const c=p.chars[0];if(c.look.speech!=='O'||c.look.amount!==90||c.hair.id!==9||c.hair.size!==1.02)throw Error('lost state');
  p.select({char:c,quiet:true});p.renderPanel('hair');return [c.look.speech,c.hair]
 }"""))
 tap('Original hair')
 assert t.evaluate('!poseme.chars[0].wig')
 assert not errors
 print('PASS controls')
 b.close()
