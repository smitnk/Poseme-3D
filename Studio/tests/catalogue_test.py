"""Run the mobile editor offline, including every rig, pose, action and face.

Set POSEME_WEB to an extracted APK's assets/web to check the release itself.
Set POSEME_ALL_NEW_GLB=1 to export and reopen every added clip on every rig.
"""
import hashlib
import json
import os
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from browser_test import WEB, QuietHandler, sync_playwright

TESTS = Path(__file__).resolve().parent
BISCUIT = '8d02d8398327205b3b7a1b0781c4a3e70e644f601889c5d3c68dd9fddec8690f'


def fixture(name):
    return json.loads((TESTS / name).read_text(encoding='utf-8'))


def run(browser, url):
    page = browser.new_page(viewport={'width': 360, 'height': 720}, is_mobile=True,
                            has_touch=True, service_workers='block')
    local, external, errors = set(), [], []

    def route_local(route):
        address = route.request.url
        if address.startswith((url, 'data:', 'blob:')):
            local.add(address)
            route.continue_()
        else:
            external.append(address)
            route.abort()

    page.route('**/*', route_local)
    page.on('websocket', lambda socket: external.append(socket.url))
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda response: errors.append(f'{response.status}: {response.url}')
            if response.status >= 400 and not response.url.endswith('/favicon.ico') else None)
    page.goto(url + '?debug')
    page.wait_for_function("window.poseme && !document.querySelector('#loading')", timeout=90000)
    page.evaluate("poseme.renderer.shadowMap.enabled=false;poseme.renderer.setPixelRatio(.65)")
    result = page.evaluate((TESTS / 'check-catalogue.js').read_text(encoding='utf-8'), {
        'baseline': fixture('studio21-catalogue.json'),
        'v22': fixture('studio22-catalogue.json'),
        'allNewExports': os.getenv('POSEME_ALL_NEW_GLB') == '1',
    })
    # UI, distinct expression states, no accidental body overrides, action key
    # compatibility, search/selection and a scene JSON round-trip per rig.
    result['faces'] = page.evaluate((TESTS / 'check-faces.js').read_text(encoding='utf-8'))
    for key, row in result['types'].items():
        assert result['faces'][key]['unique'] == len(row['names']['faces']), key
        del row['names']
    result['network'] = {'uniqueLocalURLs': len(local), 'external': external, 'errors': errors}
    result['biscuitSha256'] = BISCUIT
    print(json.dumps(result, ensure_ascii=False, indent=2), flush=True)
    assert not result['failures'] and not result['issues'], 'catalogue regression: see report'
    assert not external and not errors, result['network']
    page.close()


if __name__ == '__main__':
    assert hashlib.sha256((WEB / 'models/Biscuit.glb').read_bytes()).hexdigest() == BISCUIT
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(WEB))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=[
                '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'])
            try:
                run(browser, f'http://127.0.0.1:{server.server_port}/')
            finally:
                browser.close()
                server.shutdown()
