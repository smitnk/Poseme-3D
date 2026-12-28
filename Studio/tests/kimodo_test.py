"""Run with KIMODO_GLB pointing to the two-clip Mallow test asset."""
import os,base64
from pathlib import Path
from browser_test import WEB,QuietHandler,ThreadingHTTPServer,partial,Thread,sync_playwright
def test(t,url):
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.set_default_timeout(90000)
    t.goto(url+'?debug')
    t.wait_for_function("window.poseme && !document.querySelector('#loading')")
    def tap(name): t.get_by_role('button',name=name,exact=True).first.tap()
    def setup():
        t.evaluate("""()=>{const p=poseme;p.renderer.shadowMap.enabled=false;p.renderer.setPixelRatio(.45);
          window.Android={saveFile:(b64,mime,name)=>{window.output={b64,mime,name};return 'Saved'}};
          p.renderPanel('actions')}""")
    setup()
    with t.expect_file_chooser() as fc: tap('Import animated GLB')
    fc.value.set_files(os.environ['KIMODO_GLB'])
    t.wait_for_function("document.querySelector('.take-title')||document.querySelector('#toast').textContent.includes('failed')||document.querySelector('#panel').innerText.includes('Embedded clips')")
    print(t.locator('#panel').inner_text()[:420],t.locator('#toast').text_content(),errors,flush=True)
    assert t.locator('.take-title').count()==2
    t.reload()
    t.wait_for_function("window.poseme && !document.querySelector('#loading')")
    setup();tap('Saved')
    t.locator('.take-title').first.wait_for()
    assert all('120 keys' in s for s in t.locator('.take-title').all_text_contents())
    t.get_by_role('button',name='Play',exact=True).nth(1).tap()
    t.locator('#scrub').fill('1')
    def hips():return t.evaluate("poseme.chars[0].joints.Hips.position.toArray()")
    print('travel',hips(),flush=True)
    assert abs(hips()[1]-2.311266)<.0001
    tap('In place')
    print('in place',hips(),flush=True)
    assert abs(hips()[1]-.02614)<.001
    tap('In place')
    tap('Animated GLB')
    t.wait_for_function('window.output?.mime==="model/gltf-binary"')
    Path('walk-export.glb').write_bytes(base64.b64decode(t.evaluate('output.b64')))
    tap('Cancel')
    assert abs(hips()[1])<.001
    tap('Edit');tap('#1');tap('Replace');tap('Save action')
    t.wait_for_function("document.querySelectorAll('.take-title').length===3")
    tap('Play');t.locator('#scrub').fill('0.45')
    assert t.evaluate('poseme.getMotion().name')=='wave_and_dance'
    print('PASS saved, reload, edit, playback, travel, cancellation and GLB export',flush=True)
    if os.getenv('MOVIE'):
        tap('Export MP4')
        t.wait_for_function("window.output?.mime==='video/mp4'||document.querySelector('#toast').textContent.includes('MP4 failed')",timeout=600000)
        assert t.evaluate("output.mime")=='video/mp4'
        Path(os.environ['MOVIE']).write_bytes(base64.b64decode(t.evaluate('output.b64')))
        print('PASS MP4',flush=True)
    assert not errors,errors
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
            test(b.new_page(viewport={'width':830,'height':390},is_mobile=True,has_touch=True),f'http://127.0.0.1:{server.server_port}/')
            b.close()
        server.shutdown()
