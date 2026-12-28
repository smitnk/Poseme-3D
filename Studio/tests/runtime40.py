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

 import base64
 out=Path(os.getenv('OUT','views'));out.mkdir(exist_ok=True)
 models=t.evaluate("""async()=>{
 window.r=(await import('./face-thumb.js')).renderFace;window.s=await import('./studio.js');window.bank=(await import('./face-bank.js')).bank;window.hair=await import('./salon.js');
 const p=poseme;p.renderer.setPixelRatio(.3);p.renderer.shadowMap.enabled=false;
 return [...Object.keys(p.MODELS),...Object.keys(p.STYLES)]
 }""")
 for model in os.getenv('MODELS','').split() or models:
  print(model,flush=True)
  data=t.evaluate("""async type=>{
   const p=poseme;await p.loadScene({chars:[]});const c=await p.addCharacter(type);
   const cv=document.createElement('canvas');cv.width=cv.height=172;
   const list=[];const head=c.joints.Head;const q=head.quaternion.clone();
   for(let i=0;i<47;i++){
    hair.style(c,i,'#b1513d');
    if(!c.wig||c.wig.parent!==head)throw Error('attachment '+type+i)
    head.quaternion.copy(q);head.rotateY(i%2?1.28:-1.28);head.rotateX(i%3?.5:-.5);c.group.updateMatrixWorld(true);
    if(!c.wig.matrixWorld.elements.every(Number.isFinite))throw Error('matrix')
   }
   head.quaternion.copy(q);
   hair.style(c);
   for(let i=0;i<15;i++){
    const look={...bank[130].v,speech:hair.sounds[i]};
    if(c.surface.parts)s.setLook(c,look);
    if(i===0||i===1||(['mochi','pip','mallow','biscuit','aria'].includes(type))){
     if(i===1)hair.style(c,29,'#8d4939');else hair.style(c);
     r(p.renderer,p.scene,c,look,cv,i===1?.42:0);list.push(cv.toDataURL().split(',')[1])
    }
   }
   hair.style(c,12);const st=JSON.parse(JSON.stringify(p.sceneState()));
   await p.loadScene(st);if(p.chars[0].hair?.id!==12)throw Error('recall '+type)
   return list
  }""",model)
  for i,d in enumerate(data):(out/(model+str(i)+'.png')).write_bytes(base64.b64decode(d))
 assert not errors
 b.close()
