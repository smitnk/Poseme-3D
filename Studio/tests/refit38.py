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

 import base64
 out=Path('angles');out.mkdir(exist_ok=True)
 models=t.evaluate("""async()=>{
 window.r=(await import('./face-thumb.js')).renderFace;window.s=await import('./studio.js');window.bank=(await import('./face-bank.js')).bank;
 const p=poseme;p.renderer.setPixelRatio(.35);p.renderer.shadowMap.enabled=false;
 return [...Object.keys(p.MODELS),...Object.keys(p.STYLES)]
 }""")
 for model in ['biscuit','aria','mallow','pico','mochi','roundbuddy','robot','michelle','chibigirl','claychibi','forgekid','snowbuddy','iris','puff','mochiFemale','mallowFemale']:
  print(model,flush=True)
  data=t.evaluate("""async type=>{
   const p=poseme;await p.loadScene({chars:[]});const c=await p.addCharacter(type);
   const cv=document.createElement('canvas');cv.width=cv.height=128;
   const list=[];
   for(const i of [0,2,10,131]){
    r(p.renderer,p.scene,c,bank[i].v,cv,i===131?.75:0);list.push(cv.toDataURL().split(',')[1]);
   }
   return list
  }""",model)
  for i,d in enumerate(data):(out/(model+str(i)+'.png')).write_bytes(base64.b64decode(d))
 assert not errors
 b.close()
