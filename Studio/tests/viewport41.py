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
 t.on('console',lambda msg: print(msg.text[:150]) if msg.text.startswith('Binding') or msg.type=='error' or 'Binding' in msg.text else None)
 t.set_default_timeout(120000)
 t.goto('https://poseme.test/?debug',wait_until='domcontentloaded')
 t.wait_for_function('window.poseme && poseme.chars.length')

 t.set_viewport_size({'width':412,'height':870})
 def tap(n,s='#panel'):
  t.locator(s).get_by_role('button',name=n,exact=True).first.tap(timeout=15000)
 def shot(n):
  t.wait_for_timeout(420)
  t.screenshot(path=n+'.png')
 t.evaluate("()=>{poseme.renderer.setPixelRatio(1);poseme.frameScene()}")
 tap('Guides','#sel')
 for k in ['Line of action','Counterpose','Balance','Gravity projection','Support polygon']:tap(k)
 t.locator('#panel').evaluate('o=>o.scrollTop=0')
 shot('guide')
 tap('Clear')
 tap('Live rig')
 tap('Stick only')
 shot('live')
 def pos(k):
  return t.evaluate("""k=>{let p=poseme,b=p.getSel().char.joints[k],r=p.renderer.domElement.getBoundingClientRect(),v=b.getWorldPosition(new p.THREE.Vector3()).project(p.camera);return [r.x+(1+v.x)*r.width/2,r.y+(1-v.y)*r.height/2]}""",k)
 t.touchscreen.tap(*pos('UpperArmR'))
 assert t.evaluate("poseme.getSel().joint===poseme.getSel().char.joints.UpperArmR")
 tap('World');tap('Z')
 assert t.evaluate("poseme.tc.space==='world'&&poseme.tc.showZ&&!poseme.tc.showX&&!poseme.tc.showY")
 shot('rings')
 tap('All');tap('IK')
 t.locator('#panel select[aria-label=Body]').select_option('HandR')
 assert t.evaluate("poseme.tc.mode==='translate'&&poseme.tc.space==='world'")
 tap('Show body')
 shot('ik')
 for space in ['World','Local']:
  tap(space);tap('X')
  t.evaluate('''()=>{
   const p=poseme,tc=p.tc,v=p.getSel().joint,T=p.THREE;
   p.scene.updateMatrixWorld(true);p.camera.updateMatrixWorld(true);
   const start=tc.object.position.clone(),uv=start.clone().project(p.camera);
   const axis=new T.Vector3(1,0,0);
   if(tc.space==='local')axis.applyQuaternion(tc.object.quaternion);
   const to=start.clone().addScaledVector(axis,.06).project(p.camera);
   tc.axis='X';tc.pointerDown({x:uv.x,y:uv.y,button:0});
   tc.pointerMove({x:to.x,y:to.y,button:-1});
   const delta=tc.object.position.clone().sub(start);
   if(delta.length()<.001||delta.clone().cross(axis).length()>.0001)throw Error('axis moved outside lock '+tc.space);
   tc.pointerUp(null);
   const end=v.getWorldPosition(new T.Vector3());
   if(end.distanceTo(start)<1e-5||end.distanceTo(tc.object.position)>.0001)throw Error('end mismatch');
  }''')
 tap('All')
 tap('Save pose');tap('Done')
 tap('Guides','#sel')
 for k in ['Motion arc','Timing','Spacing','Easing','Anticipation','Overshoot','Follow-through']:tap(k)
 t.evaluate("poseme.preview('Hello')")
 t.wait_for_function("poseme.getMotion()&&poseme.guides.samples>16")
 tap('Guides','#sel')
 assert t.evaluate('!!poseme.getMotion()')
 shot('arc')
 tap('Playback')
 assert t.evaluate("!!poseme.getMotion()")
 t.evaluate("poseme.finishMotion(false);poseme.guides.reset();poseme.renderPanel('lips')")
 tap('A / Ah')
 t.wait_for_timeout(310)
 t.evaluate("poseme.renderPanel('face')")
 tap('Original')
 tap('Sad')
 assert t.evaluate("poseme.chars[0].look.speech==='A'&&poseme.chars[0].look.nativeBase[4]===1")
 t.evaluate("poseme.preview('Hello')")
 assert t.evaluate("poseme.chars[0].look.speech==='A'")
 assert not errors
 print('PASS live rig, guides, playback, speech and native face')
