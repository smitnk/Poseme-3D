"""Phone-sized landscape canvas and hide/show regression test."""
from browser_test import WEB, QuietHandler, sync_playwright, partial, ThreadingHTTPServer, Thread, os

def check(page,url):
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url+'?debug')
    page.wait_for_function("window.poseme && !document.querySelector('#loading')",timeout=90000)
    page.evaluate("""() => {
        poseme.renderer.shadowMap.enabled=false;
        poseme.renderer.setPixelRatio(.65);
        window.calls=[];
        window.Android={setCanvasMode:on=>calls.push(on)};
    }""")
    def tap(name):
        page.get_by_role("button",name=name,exact=True).first.tap()
    def full():
        page.wait_for_function("""() => {
          const r=poseme.renderer.domElement.getBoundingClientRect();
          return r.width===innerWidth && r.height===innerHeight &&
          !document.querySelector('section').offsetWidth && !document.querySelector('header').offsetWidth
        }""")
    tap('Poses')
    page.get_by_role('combobox',name='Filter poses').select_option('release24')
    assert page.locator('.library-card').count()==104
    tap('Offer an idea')
    before=page.evaluate("poseme.sceneState().chars")
    tap('Hide controls')
    full()
    assert page.evaluate("poseme.sceneState().chars")==before
    tap('Show controls')
    assert page.locator('.library-filter').input_value()=='release24'
    tap('Actions')
    page.get_by_role('combobox',name='Filter actions').select_option('release24')
    assert page.locator('.library-card').count()==104
    tap('Talk with a palm up')
    page.locator('#scrub').fill('0.33')
    tap('Hide controls')
    full()
    page.set_viewport_size({'width':390,'height':830})
    full()
    assert page.evaluate('posemeBack()')
    assert page.evaluate('poseme.getMotion().t===.33')
    tap('Cancel')
    tap('Joints')
    page.set_viewport_size({'width':830,'height':390})
    page.locator('#panel select').first.select_option(index=1)
    joint=page.evaluate('poseme.getSel().joint.name')
    tap('Hide controls')
    full()
    assert page.evaluate('poseme.getSel().joint.name')==joint
    tap('Show controls')
    assert page.evaluate('calls')==[True,False]*3
    assert not errors,errors
    print('PASS canvas size, rotation, pose, selection, filters, playback, Back and immersive bridge requests')

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
            check(b.new_page(viewport={'width':830,'height':390},is_mobile=True,has_touch=True),f'http://127.0.0.1:{server.server_port}/')
            b.close()
        server.shutdown()
