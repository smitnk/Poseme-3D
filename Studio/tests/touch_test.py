"""Drag with real mobile touch events, including cancellation and off-axis input."""
from browser_test import WEB,QuietHandler,ThreadingHTTPServer,partial,Thread,sync_playwright,os
def check(t,url):
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.on('console',lambda m:errors.append(m.text[:500]) if m.type=='error' else None)
    t.goto(url+'?debug')
    t.wait_for_function("window.poseme && !document.querySelector('#loading')",timeout=120000)
    import math
    t.set_default_timeout(40000)
    cd=t.context.new_cdp_session(t)
    t.evaluate('''()=>{ window.events=[]; for(let type of ['pointermove','pointerup','pointerdown','pointercancel','lostpointercapture'])document.addEventListener(type,e=>events.push([type,e.clientX,e.clientY]),true) }''')
    t.evaluate("""()=>{const p=poseme,c=p.chars[0];p.applyPreset(c,'Idle');p.frameScene();p.requestRender();p.renderer.setPixelRatio(.6);
    window.screenp=k=>{
    const v=c.joints[k].getWorldPosition(new p.THREE.Vector3()).project(p.camera),r=document.querySelector('#stage').getBoundingClientRect();
    return [r.x+r.width*(v.x+1)/2,r.y+r.height*(1-v.y)/2,v.z]
    }
    window.roll=k=>{let bone=c.joints[k],q=bone.userData.rest.clone().invert().multiply(bone.quaternion);return 2*Math.atan2(Math.abs(q.y),Math.abs(q.w))*180/Math.PI};
    }""")
    t.get_by_role('button',name='Touch',exact=True).tap()
    t.wait_for_timeout(400)
    def finger(k,dx,dy,n=5):
        x,y=t.evaluate("""k=>{let r=document.querySelector('[data-part="'+k+'"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}""",k)
        def evt(event,x,y):
            cd.send('Input.dispatchTouchEvent',dict(type=event,touchPoints=[] if event=='touchEnd' else [dict(x=x,y=y,id=11)]))
        pt=t.evaluate('screenp("HandR")')
        evt('touchStart',x,y)
        for i in range(n):evt('touchMove',x+dx*(i+1)/n,y+dy*(i+1)/n)
        t.wait_for_timeout(200)
        evt('touchEnd',x+dx,y+dy)
        t.wait_for_timeout(300)
        end=t.evaluate('screenp("HandR")')
        assert 'pointercancel' not in t.evaluate('events.splice(0).map(e=>e[0])')
        print('drag',k,x,y,'goal',dx,dy,'actual',end[0]-pt[0],end[1]-pt[1],end[2]-pt[2],'roll',t.evaluate('roll("ForearmR")'),'part',t.locator('.pad-top > select').input_value(),flush=True)
        return [b-a for a,b in zip(pt,end)]
    def lock(n):
        t.locator('.pad-options select').select_option(n)

    def check_axis(dx,dy,x,y):
        a,b,_=finger('HandR',dx,dy)
        assert abs(x-a)<.02 and abs(y-b)<.02,(a,b)
    check_axis(-16,-34,-16,-34)
    lock('0')
    check_axis(21,-30,21,0)
    lock('1')
    check_axis(-20,-21,0,-21)
    lock('3')
    a,b,z=finger('HandR',-10,14)
    assert math.hypot(a,b)<.02 and z<-.0001
    t.locator('[aria-label="Rotate mode"]').tap()
    lock('3')
    finger('HandR',0,175)
    assert abs(t.evaluate('roll("HandR")')-55)<.01
    t.locator('[aria-label="Remove limb twist"]').tap()
    assert t.evaluate('roll("HandR")')<.01
    t.locator('[aria-label="Joint limits"]').tap()
    assert t.evaluate("localStorage.getItem('poseme.limits')")=='off'
    finger('HandR',0,175)
    assert t.evaluate('roll("HandR")')>60
    t.locator('[aria-label="Joint limits"]').tap()
    assert t.evaluate("localStorage.getItem('poseme.limits')")=='on'
    t.locator('[aria-label="Remove limb twist"]').tap()
    assert t.evaluate('roll("HandR")')<.01
    assert not errors, errors
    print('PASS touch, axes, depth, wrist twist cap, override, untwist')

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
            check(b.new_page(viewport={'width':846,'height':390},is_mobile=True,has_touch=True),f'http://127.0.0.1:{server.server_port}/')
            b.close()
        server.shutdown()
