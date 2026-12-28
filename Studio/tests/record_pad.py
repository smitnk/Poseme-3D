from browser_test import WEB, QuietHandler,ThreadingHTTPServer,partial,Thread,sync_playwright
import os,time,sys,base64,json
from pathlib import Path
mode=sys.argv[1]
out=Path(mode);out.mkdir(exist_ok=True)
frames=[]
def demo(t,url):
 t.on('pageerror',lambda e:print('ERROR',e,e.stack))
 t.goto(url+'?debug')
 t.wait_for_function("window.poseme && !document.querySelector('#loading')",timeout=90000)
 # Advance the editor and its actual pointer handlers by one movie tick per capture.
 t.evaluate("""()=>{
  const p=poseme,c=p.chars[0];p.renderer.setPixelRatio(.94);
  p.renderer.shadowMap.enabled=true;
  p.applyPreset(c,'Idle');p.frameScene();p.requestRender();
  const raf=window.requestAnimationFrame;window.queue=[];
  window.requestAnimationFrame=fn=>queue.push(fn);
  window.timeNow=performance.now(); performance.now=()=>window.timeNow;
  window.step=()=>{timeNow+=1000/15;queue.splice(0).forEach(fn=>fn(timeNow))};
 }""")
 t.wait_for_function("queue.length>0",polling=100)
 cd=t.context.new_cdp_session(t)
 n=0
 def grab(rep=1):
    nonlocal n
    filename=f'{n:04}.jpg';n+=1
    data=cd.send('Page.captureScreenshot',dict(format='jpeg',quality=94,fromSurface=True,optimizeForSpeed=True))
    (out/filename).write_bytes(base64.b64decode(data['data']))
    frames.extend([filename]*rep)
 def snap(ticks=1,hold=1):
    if mode=='pilot':
        t.evaluate('(n)=>{for(let i=0;i<n;i++)step()}',ticks)
        grab(hold)
    else:
        for i in range(ticks):
            t.evaluate('step()')
            grab(hold if i==ticks-1 else 1)
 def point(q):
    return t.evaluate('''q=>{let el=document.querySelector(q);let r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width]}''',q)
 def touch(q,hold=5):
    x,y,_=point(q)
    t.mouse.click(x,y)
    snap(1,hold)
    print(n,q,t.evaluate("document.querySelector('.pad-top > select')?.value"),time.time(),flush=True)
 def pick(k):
    touch('[data-part="'+k+'"]',6)
    assert t.evaluate("document.querySelector('.pad-top > select').value")==k,k
 def swipe(k,dx,dy,n=14):
    x,y,_=point('[data-part="'+k+'"]')
    def event(kind,px,py):
        cd.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=[] if kind=='touchEnd' else [dict(x=px,y=py,id=12)]))
    event('touchStart',x,y)
    for i in range(n):
        f=(i+1)/n;f=f*f*(3-2*f)
        event('touchMove',x+f*dx,y+f*dy)
        snap(1,1 if i<n-1 else 6)
    print(k,dx,dy,t.evaluate("document.querySelector('.pad-hint').textContent"),flush=True)
    event('touchEnd',x+dx,y+dy)
    snap(1,6)
 def lock(value):
    t.evaluate("""value=>{let select=document.querySelector('.pad-options select');select.value=value;select.dispatchEvent(new Event('change'))}""",value)
    snap(1,12)
 snap(1,12)
 touch('#sel .pad-entry + button',14)
 swipe('HandR',-16,-33)
 lock('1')
 swipe('HandR',19,-34,12)
 lock('0')
 swipe('HandR',-16,21,10)
 touch('[aria-label="Rotate mode"]',6)
 lock('3')
 swipe('HandR',0,163,18)
 touch('[aria-label="Remove limb twist"]',12)
 lock('free')
 swipe('@torso',43,9,12)
 swipe('@hips',0,16,9)
 touch('.pad-top button[aria-label="Show rig"]',10)
 touch('.pad-done',7)
 touch('#focus-stage',18)
 (out/'sequence.json').write_text(json.dumps(frames))
 print('finished',n,len(frames))
with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
 Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    demo(b.new_page(viewport={'width':900,'height':428},is_mobile=True,has_touch=True),f'http://127.0.0.1:{server.server_port}/')
    b.close()
