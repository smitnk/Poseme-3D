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



 names=t.evaluate('''async()=>{
  const p=poseme,s=await import('./studio.js'),u=await import('./guides.js');
  const c=p.chars[0];p.select({char:c,quiet:true});p.frameScene();
  p.renderer.setPixelRatio(.7);p.renderer.shadowMap.enabled=false;
  p.renderPanel('guides');window.keys=u.sets.flatMap(([,list])=>list);
  window.actor=c;window.anim=s.makeClip(c,'Hello');
  return keys
 }''')
 out=Path(os.getenv('OUT','overlays'));out.mkdir(exist_ok=True)
 assert len(names)==20
 for key,label in names:
  t.evaluate('''key=>{
   const p=poseme;
   const button=()=>[...document.querySelectorAll('#panel button')].find(n=>n.textContent===keys.find(([k])=>k===key)[1]);
   button().click();
   if(button().getAttribute('aria-pressed')!=='true'||p.guides.on.size!==1||!p.guides.on.has(key))throw Error(key);
   const g=p.guides,m={clip:anim,t:0};
   if(keys.findIndex(([k])=>k===key)>=13){
     p.preview('Hello');const motion=p.getMotion();motion.playing=false;
     for(let i=0;i<=36;i++){
       motion.t=i/48;motion.clip.sample(motion.t);actor.group.updateMatrixWorld(true);g.draw(actor,motion)
     }
   }
   p.requestRender();
  }''',key)
  t.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
  if key!='sil':
   assert t.evaluate('''()=>{const cv=poseme.guides.canvas;
    return !cv.hidden&&cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data.some(n=>n>0)}'''),key
  t.locator('#stage').screenshot(path=out/(key+'.png'))
  t.evaluate('''()=>{const p=poseme;p.finishMotion(false);p.guides.reset();p.renderPanel('guides')}''')
  print('PASS',key,label)
 assert not errors
 b.close()
