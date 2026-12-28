"""Verify discovery of the exact new source-backed entries in the editor."""
from functools import partial
from http.server import ThreadingHTTPServer
from os import getenv
from threading import Thread

from browser_test import WEB, QuietHandler, sync_playwright


def run(page, url):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url + '?debug')
    page.wait_for_function("window.poseme && !document.querySelector('#loading')", timeout=90000)
    page.evaluate("poseme.renderer.shadowMap.enabled=false;poseme.renderer.setPixelRatio(.65)")
    page.evaluate("""async () => {
      await poseme.loadScene({chars:[]});
      const c=await poseme.addCharacter('biscuit');
      poseme.select({char:c,quiet:true});
      poseme.renderPanel('actions');
    }""")
    select = page.get_by_role('combobox', name='Filter actions')
    release = select.locator('option').all_text_contents()
    assert any(x.startswith('New in 2.3 · ') for x in release), release
    rows = page.evaluate("""async () => {
      const {motionReactions}=await import('./motion-reactions.js');
      return motionReactions.map(({name,poseName,source})=>({name,poseName,source}));
    }""")
    assert rows and len({x['source'] for x in rows}) == len(rows), rows
    select.select_option('release23')
    assert set(page.locator('.library-card').evaluate_all("(a)=>a.map(x=>x.getAttribute('aria-label'))")) == {x['name'] for x in rows}
    target = rows[0]
    search = page.get_by_role('searchbox', name='Search actions')
    search.fill(target['source'])
    assert page.get_by_role('button', name=target['name'], exact=True).count() == 1
    page.get_by_role('button', name=target['name'], exact=True).tap()
    page.locator('#scrub').wait_for()
    page.get_by_role('button', name='Cancel', exact=True).tap()
    assert select.input_value() == 'release23'
    assert search.input_value() == target['source']
    page.evaluate("poseme.renderPanel('poses')")
    page.get_by_role('combobox', name='Filter poses').select_option('release23')
    assert set(page.locator('.library-card').evaluate_all("(a)=>a.map(x=>x.getAttribute('aria-label'))")) == {x['poseName'] for x in rows}
    for viewport in ({'width':320,'height':640}, {'width':740,'height':360}):
        page.set_viewport_size(viewport)
        page.wait_for_function("document.querySelector('#panel').clientWidth>0")
        assert page.locator('#panel').evaluate("(p)=>p.scrollWidth<=p.clientWidth+1")
        assert page.get_by_role('combobox', name='Filter poses').input_value()=='release23'
    assert not errors, errors
    print(f'PASS New in 2.3 shows exactly {len(rows)} reaction/fighting actions and poses, source search works and filters survive preview.')


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(WEB))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=getenv('CHROMIUM'), args=[
                '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'])
            page = browser.new_page(viewport={'width':360, 'height':740}, is_mobile=True, has_touch=True)
            page.set_default_timeout(30000)
            run(page, f'http://127.0.0.1:{server.server_port}/')
            browser.close()
        server.shutdown()
