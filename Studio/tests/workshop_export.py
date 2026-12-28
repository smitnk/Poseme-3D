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

 out=Path('expressions38');out.mkdir(exist_ok=True)
 types=t.evaluate("""async()=>{
 window.s=await import('./studio.js');window.bk=(await import('./face-bank.js')).bank;
 window.exp=await import('./action-file.js');window.im=await import('./animated-import.js');
 window.loader=new (await import('three/addons/loaders/GLTFLoader.js')).GLTFLoader();
 poseme.renderer.setPixelRatio(.33);
 return Object.keys(s.cast)
 }""")
 for model in types:
  print(model,flush=True)
  with t.expect_download() as dl:
   print(t.evaluate("""async type=>{
    const p=poseme;await p.loadScene({chars:[]});const c=await p.addCharacter(type);
    s.setLook(c,bk[0].v);const d=s.makeClip(c,'Hello').data;
    d.loop=false;d.frames.forEach((f,i)=>f.look=bk[Math.round(2*i/(d.frames.length-1))].v);
    const bytes=await exp.animatedGLB(c,d),g=await loader.parseAsync(bytes.buffer,'');
    if(!im.playable(g.animations[0]))throw Error('clip invalid');
    const m=im.player(g.scene,g.animations[0]);let start,end;
    for(const u of [0,.25,.5,.75,1]){
     m.sample(u);let active=[];
     g.scene.traverse(o=>{if(o.isMesh&&o.userData.posemeExpression&&o.morphTargetInfluences)active.push(JSON.stringify(o.morphTargetInfluences))});
     if(active.length!==1)throw Error('active '+active);
     if(!u)start=active[0];else end=active[0];
    }
    if(start===end)throw Error('no change');
    const back=im.convert(c,g,0);
    if(!back||back.frames[0].look.m!==bk[0].v.m||back.frames.at(-1).look.l!==bk[2].v.l)throw Error('conversion');
    const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([bytes]));link.download=type+'.glb';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500);
    return [start,end,bytes.length]
   }""",model))
  dl.value.save_as(out/(model+'.glb'))
 assert not errors
 b.close()
