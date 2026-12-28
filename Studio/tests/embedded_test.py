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
    src=Path(os.environ['KIMODO_GLB'])
    from tempfile import TemporaryDirectory
    tmp=TemporaryDirectory()
    f=Path(tmp.name)/'other-rig.glb'
    f.write_bytes(src.read_bytes().replace(b'UpperArm.L',b'OtherArm.L'))
    t.set_default_timeout(120000)
    t.evaluate('poseme.renderer.shadowMap.enabled=false')
    t.evaluate('''async()=>{await poseme.loadScene({chars:[]})}''')
    t.evaluate('poseme.renderer.setPixelRatio(.36);poseme.renderPanel("actions")')
    def tap(label):t.get_by_role('button',name=label,exact=True).first.tap()
    def load(path):
     with t.expect_file_chooser() as fc:tap('Import animated GLB')
     fc.value.set_files(str(path.resolve()))
    load(WEB/'models/Mallow-Mittens.glb')
    t.wait_for_function('document.querySelector("#toast").textContent.includes("No animation")')
    print('PASS no clips',flush=True)
    load(f)
    t.wait_for_function('document.querySelector("#panel").innerText.includes("Embedded clips")||document.querySelector("#toast").textContent.includes("failed")')
    print(t.locator('#panel').inner_text(),t.locator('#toast').text_content(),flush=True)
    assert t.get_by_role('button',name='Play',exact=True).count()==2
    t.get_by_role('button',name='Play',exact=True).nth(1).tap()
    def y():return t.evaluate("poseme.chars.at(-1).group.getObjectByName('Hips').position.y")
    t.locator('#scrub').fill('1')
    print(y(),flush=True)
    assert y()>2.30
    t.locator('#scrub').fill('0.3')
    assert .03<y()<2
    tap('Back to clips')
    assert abs(y())<.00001
    print('PASS generic animated file, seek after end and cancel')
    assert not errors,errors
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
            test(b.new_page(viewport={'width':830,'height':390},is_mobile=True,has_touch=True),f'http://127.0.0.1:{server.server_port}/')
            b.close()
        server.shutdown()
