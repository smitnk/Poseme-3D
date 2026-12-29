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
 out=Path(os.getenv('OUT','cast41'));out.mkdir(exist_ok=True)
 models=t.evaluate("""async()=>{
 window.lib=await import('./studio.js');window.gu=await import('./guides.js');
 window.bank=(await import('./face-bank.js')).bank;
 const p=poseme;p.renderer.setPixelRatio(.7);p.renderer.shadowMap.enabled=false;
 const g=p.guides;
 for(const [,items] of gu.sets)for(const [k] of items)g.on.add(k);
 g.enabled=true;
 return [...Object.keys(p.MODELS),...Object.keys(p.STYLES)]
 }""")
 for model in models:
  data=t.evaluate("""async type=>{
   const p=poseme,T=p.THREE,g=p.guides;
   const check=(x,msg)=>{if(!x)throw Error(type+' '+msg)};
   p.closePanel();await p.loadScene({chars:[]});
   const c=await p.addCharacter(type);p.select({char:c,quiet:true});
   p.applyPreset(c,'Idle');p.frameScene();p.camera.updateMatrixWorld(true);c.group.updateMatrixWorld(true);
   p.openLive(c);const j=c.joints;
   const snapshot=()=>JSON.stringify(p.sceneState().chars);
   const state=snapshot();const start=performance.now();
   for(let i=0;i<20;i++)g.draw(c,null);
   const ms=(performance.now()-start)/20;
   check(snapshot()===state,'guides modified pose');
   const r=g.canvas.getBoundingClientRect(),pt=j.HandL.getWorldPosition(new T.Vector3()).project(p.camera);
   check(g.pick((1+pt.x)*r.width/2,(1-pt.y)*r.height/2),'projected wrist');
   const v=lib.skeletonPose(c);check(lib.validSkeletonPose(v)&&lib.applySkeletonPose(c,v),'transfer');
   p.select({char:c,joint:j.UpperArmL});p.scene.updateMatrixWorld(true);
   const tc=p.tc,base=j.UpperArmL.quaternion.clone(),point=j.UpperArmL.getWorldPosition(new T.Vector3()).project(p.camera);
   tc.axis='Y';tc.pointerDown({x:point.x,y:point.y,button:0});
   for(let i=0;i<12;i++)tc.pointerMove({x:point.x+.018*i,y:point.y+.012*i,button:-1});
   tc.pointerUp(null);check(base.angleTo(j.UpperArmL.quaternion)>.001,'FK');
   const pos=b=>b.getWorldPosition(new T.Vector3());
   for(const k of ['HandL','HandR','FootL','FootR']){
    if(!j[k])continue;
    const chain=p.ikChainFor(c,j[k]);check(chain,k+' IK chain');
    const [a,b,e]=chain.js,dist=()=>[pos(a).distanceTo(pos(b)),pos(b).distanceTo(pos(e))],len=dist();
    const origin=pos(e);
    for(let i=1;i<=15;i++)p.solveIK(chain,origin.clone().add(new T.Vector3(.002*i,.005*i,.008*i)));
    check(dist().every((n,i)=>Math.abs(n-len[i])<.003),k+' stretch '+[len,dist()]);
    check(origin.distanceTo(pos(e))>.0001,k+' immobile');
   }
   p.select({char:c,quiet:true});
   const look={...bank[3].v,...(c.surface.parts?{speech:'O',amount:72}:{})};
   lib.setLook(c,look);
   const clip=lib.makeClip(c,'Hello'),m={clip,t:0};
   for(let i=0;i<=16;i++){
    m.t=i/16;clip.sample(m.t);
    c.group.updateMatrixWorld(true);g.draw(c,m);
    check(Object.values(j).every(b=>b.matrixWorld.elements.every(Number.isFinite)),'matrix');
    check(c.look?.m===look.m&&c.look?.speech===look.speech,'expression dropped');
   }
   check(g.samples>5,'arc');
   c.group.rotation.y=.52;clip.sample(.34);c.group.updateMatrixWorld(true);
   g.on.delete('sil');g.enabled=false;g.live=true;
   p.frameScene();p.requestRender();
   return [type,Number(ms.toFixed(3)),Object.keys(j).length,c.surface.parts?'native':'legacy']
  }""",model)
  t.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))")
  t.locator('#stage').screenshot(path=out/(model+'.png'))
  t.evaluate("poseme.guides.on.add('sil');poseme.guides.enabled=true")
  print('PASS',*data,flush=True)
 assert not errors
 b.close()
