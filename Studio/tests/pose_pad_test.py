"""Touch both sticks on the actual editor, then check the resulting live bones."""
from browser_test import WEB,QuietHandler,ThreadingHTTPServer,partial,Thread,sync_playwright,os

def check(t,url):
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.set_default_timeout(90000)
    t.goto(url+'?debug')
    t.wait_for_function("window.poseme && !document.querySelector('#loading')")
    t.evaluate('''()=>{
      const p=poseme;p.renderer.setPixelRatio(.43);p.renderer.shadowMap.enabled=false;
      window.current=()=>p.chars[0];
      window.state=()=>JSON.stringify(p.sceneState().chars);
      window.pos=name=>current().joints[name].getWorldPosition(new p.THREE.Vector3()).toArray();
      window.dist=(x,y)=>Math.hypot(...x.map((v,i)=>v-y[i]));
      window.sane=()=>Object.values(current().joints).every(b=>Math.abs(b.quaternion.length()-1)<.0005 && b.matrixWorld.elements.every(Number.isFinite));
    }''')
    cd=t.context.new_cdp_session(t)
    def touch(kind,points):
        cd.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':points})
    def drag(left,right=None):
        coords=t.evaluate('''()=>Array.from(document.querySelectorAll('.pad-wheel')).map(w=>{
           const r=w.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width*.34]
        })''')
        points=[dict(id=i+1,x=x+r*v[0],y=y+r*v[1]) for i,((x,y,r),v) in enumerate(zip(coords,[left,right])) if v]
        touch('touchStart',points)
        try:
            t.wait_for_function("document.querySelectorAll('.pad-wheel.held').length==="+str(len(points)))
            t.wait_for_timeout(210)
        finally:touch('touchEnd',[])
        assert t.evaluate('sane()')
    def tap(sel):
        t.locator(sel).first.tap()
    def choose(k):
        t.locator('.pad-top > select').select_option(k)
    for i,name in enumerate(['mallow','mochi','biscuit','pico','mallowFemale','mochiFemale']):
        t.evaluate('''async type=>{
           const p=poseme;await p.loadScene({chars:[]});
           const c=await p.addCharacter(type);p.select({char:c,quiet:true});
           p.applyPreset(c,'Idle');p.frameScene()
        }''',name)
        before=t.evaluate('state()')
        tap('.pad-entry')
        assert t.locator('.pad-top > select').input_value()=='@torso'
        assert t.locator('.pad-top > select option').count()>=t.evaluate('Object.keys(current().joints).length')
        drag((.6,.25),(-.6,-.4))
        bent=t.evaluate('state()')
        assert bent!=before
        tap('[aria-label="Undo pad edit"]')
        assert t.evaluate('state()')==before
        tap('[aria-label="Redo pad edit"]')
        assert t.evaluate('state()')==bent
        choose('HandL')
        start=t.evaluate("pos('HandL')")
        drag((.15,-.75),(.45,.45))
        assert t.evaluate("start=>dist(pos('HandL'),start)>.005",start)
        tap('[aria-label="Rotate mode"]')
        prev=t.evaluate('state()')
        drag(None,(.7,.1))
        assert t.evaluate('state()')!=prev
        if name!='pico':
            choose('@hips')
            feet=t.evaluate("['FootL','FootR'].map(pos)")
            drag((0,.75))
            assert t.evaluate("x=>['FootL','FootR'].every((k,i)=>dist(pos(k),x[i])<.012)",feet),name
            choose('FootR')
            drag((-.6,-.55))
        else:
            choose('Roller')
            prev=t.evaluate('state()')
            drag((.4,.35))
            assert t.evaluate('state()')!=prev
        tap('[aria-label="Add pose to action"]')
        if not i:
            t.set_viewport_size({'width':360,'height':760})
            assert t.evaluate('''()=>[...document.querySelectorAll('#pose-pad button,#pose-pad select,.pad-wheel')].every(e=>{
               const r=e.getBoundingClientRect(); return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight
            })''')
        after=t.evaluate('state()')
        assert t.evaluate('posemeBack()')
        assert not t.locator('#pose-pad').count()
        assert t.evaluate('state()')==after
        t.set_viewport_size({'width':860,'height':396})
        t.evaluate('poseme.undo()')
        assert t.evaluate('state()')==before
        t.evaluate('poseme.ACTS.redo()')
        assert t.evaluate('state()')==after
        print(name,'PASS two thumbs, IK, rotation, fold, history, exit and scene restore',flush=True)
    assert not errors,errors

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
            check(b.new_page(viewport={'width':860,'height':396},is_mobile=True,has_touch=True),f'http://127.0.0.1:{server.server_port}/')
            b.close()
        server.shutdown()
