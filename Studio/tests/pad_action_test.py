"""Take two keys using the phone UI, reload them, preview and save an action."""
from browser_test import WEB,QuietHandler,ThreadingHTTPServer,partial,Thread,sync_playwright,os

def check(t,url):
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.set_default_timeout(60000)
    t.goto(url+'?debug')
    t.wait_for_function("window.poseme && !document.querySelector('#loading')")
    t.evaluate("""() => {
      poseme.renderer.setPixelRatio(.5)
      poseme.renderer.shadowMap.enabled=false
      window.arm=()=>poseme.chars[0].joints.UpperArmR.quaternion.toArray()
    }""")
    def tap(name): t.get_by_role('button',name=name,exact=True).first.tap()
    def close_to(q):
        return t.evaluate('q=>arm().every((n,i)=>Math.abs(n-q[i])<1e-5)',q)
    tap('Pose Pad')
    tap('Add pose to action')
    first=t.evaluate('arm()')
    t.locator('.pad-top > select').select_option('HandR')
    wheel=t.locator('.pad-left .pad-wheel')
    r=wheel.bounding_box()
    t.mouse.move(r['x']+r['width']*.27,r['y']+r['height']*.25)
    t.mouse.down()
    t.wait_for_function('q=>arm().some((n,i)=>Math.abs(n-q[i])>.04)',arg=first)
    t.mouse.up()
    second=t.evaluate('arm()')
    tap('Add pose to action')
    tap('Done posing')
    tap('Actions')
    tap('#1')
    assert close_to(first)
    tap('#2')
    assert close_to(second)
    tap('Preview')
    t.wait_for_function('poseme.getMotion()!==null')
    tap('Cancel')
    tap('Save action')
    t.locator('.take-title').first.wait_for()
    assert 'My action · 2 s · 2 keys' in t.locator('.take-title').first.inner_text()
    assert not errors,errors
    print('PASS Pose Pad keys, reloading individual poses, preview and saved action')

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
            check(b.new_page(viewport={'width':860,'height':396},is_mobile=True,has_touch=True),f'http://127.0.0.1:{server.server_port}/')
            b.close()
        server.shutdown()
