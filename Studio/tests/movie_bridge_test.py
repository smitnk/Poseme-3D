import os
from pathlib import Path
from browser_test import WEB,QuietHandler,ThreadingHTTPServer,partial,Thread,sync_playwright
def test(t,url):
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.on('console',lambda e:print(e.text[:250]) if e.type=='error' else None)
    t.goto(url+'?debug')
    t.wait_for_function("window.poseme && !document.querySelector('#loading')",timeout=90000)
    t.evaluate("""()=>{
      const p=poseme;
      window.Android={saveFile:(b64,mime,name)=>{
        window.movieOutput={b64,mime,name};return 'Saved to Downloads';
      }};
      p.renderPanel('actions');
    }""")
    t.locator('.library-filter').select_option('release25')
    assert t.locator('.library-card').count()==54
    t.get_by_role('button',name='Announce good news',exact=True).tap(timeout=90000)
    t.locator('#scrub').fill('0.3')
    t.get_by_role('button',name='Export MP4').tap(timeout=90000)
    t.wait_for_function("window.movieOutput || document.querySelector('#toast').innerText.includes('MP4 failed')",timeout=240000)
    assert not errors,errors
    result=t.evaluate('window.movieOutput')
    assert result and result['mime']=='video/mp4' and result['name'].endswith('.mp4')
    import base64
    Path(os.getenv('MOVIE','Poseme-Dialogue.mp4')).write_bytes(base64.b64decode(result['b64'],validate=True))
    print('PASS dialogue library, selection, MP4 and Android bridge payload')
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
            test(b.new_page(viewport={'width':830,'height':390},is_mobile=True,has_touch=True),f'http://127.0.0.1:{server.server_port}/')
            b.close()
        server.shutdown()
