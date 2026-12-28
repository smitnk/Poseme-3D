"""Exercise the actual embedded editor using Chromium and a loopback server."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
WEB = Path(os.environ.get("POSEME_WEB", ROOT / "app/src/main/assets/web"))

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def run(browser, url):
    page = browser.new_page(viewport={"width": 393, "height": 830},
                            is_mobile=True, has_touch=True)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("requestfailed", lambda request: errors.append(request.url))
    page.set_default_timeout(60000)
    page.goto(url)
    page.wait_for_function("window.poseme && !document.querySelector('#loading')")
    page.evaluate("poseme.renderer.shadowMap.enabled=false;poseme.renderer.setPixelRatio(.65)")
    def tap(name):
        if os.getenv("TRACE_CONTROLS"): print("Tap",name,flush=True)
        page.get_by_role("button", name=name, exact=True).first.tap()

    def check_stage():
        assert page.evaluate("""() => {
          const r = document.querySelector('canvas').getBoundingClientRect();
          const panel = document.querySelector('#panel').getBoundingClientRect();
          return r.height > 170 && r.width > 240 && (r.bottom <= panel.top || r.right <= panel.left);
        }""")

    print(page.evaluate((ROOT / "tests/check-studio.js").read_text()), flush=True)
    print(page.evaluate((ROOT / "tests/check-actions.js").read_text()), flush=True)
    print(page.evaluate((ROOT / "tests/check-faces.js").read_text()), flush=True)
    print(page.evaluate((ROOT / "tests/check-expression-actions.js").read_text()), flush=True)
    print(page.evaluate((ROOT / "tests/check-playback-speeds.js").read_text()), flush=True)
    page.reload()
    page.wait_for_function("window.poseme && !document.querySelector('#loading')")
    page.evaluate("poseme.renderer.shadowMap.enabled=false;poseme.renderer.setPixelRatio(.65)")
    tap("Cast")
    tap("Replace selected")
    tap("Pico")
    page.wait_for_function("poseme.chars.length===1 && poseme.chars[0]?.type==='pico'")
    tap("Poses")
    tap("Signal")
    tap("Actions")
    tap("Radar")
    page.locator("#scrub").fill("0.36")
    assert page.evaluate("!poseme.getMotion().playing")
    tap("Keep pose")
    tap("Joints")
    page.locator('select[aria-label=Mechanics]').select_option("Panel")
    page.locator("#panel input").first.fill("-25")
    assert page.evaluate("poseme.getSel().joint.name==='Panel'")
    check_stage()
    page.set_viewport_size({"width":820,"height":378})
    page.wait_for_function("innerWidth > innerHeight")
    check_stage()
    assert page.evaluate("window.posemeBack()")
    tap("Hands")
    tap("Right")
    tap("Point")
    tap("Cast")
    tap("Mochi")
    page.wait_for_function("poseme.chars.length===2 && poseme.getSel()?.char?.type==='mochi'")
    tap("Save scene")
    tap("Reset")
    tap("Scene")
    page.locator("#panel button",has_text="Quick ").first.tap()
    page.wait_for_function("poseme.chars.length===2 && poseme.getSel()?.char?.type==='mochi'")
    with page.expect_download() as export:
        tap("Export PNG")
    data = export.value.path().read_bytes()
    assert data.startswith(b"\x89PNG") and len(data)>5000
    page.set_viewport_size({"width":393,"height":830})
    def restart():
        page.reload()
        page.wait_for_function("window.poseme && !document.querySelector('#loading')")
        page.evaluate("poseme.renderer.shadowMap.enabled=false;poseme.renderer.setPixelRatio(.65)")
    restart()
    tap("Actions")
    tap("Create")
    tap("Add frame")
    tap("Face")
    tap("Wink L")
    tap("Add frame")
    tap("Actions")
    page.locator("input.action-name").fill("My wink")
    tap("Preview")
    page.locator("#scrub").fill("1")
    assert page.evaluate("poseme.chars[0].joints.EyeL.scale.z<.2")
    tap("1×")
    tap("Save action")
    title = page.locator(".take-title").first
    title.wait_for()
    assert title.inner_text()=="My wink · 4 s · 2 keys", title.inner_text()
    restart()
    tap("Actions")
    tap("Saved")
    title.wait_for()
    tap("Play")
    page.locator("#scrub").fill("1")
    assert page.evaluate("poseme.getMotion().clip.duration===4 && poseme.chars[0].joints.EyeL.scale.z<.2")
    tap("Cancel")
    with page.expect_download() as export:
        tap("Export JSON")
    backup=export.value.path().read_bytes()
    assert b"poseme.action.v1" in backup
    with page.expect_download() as export:
        tap("Animated GLB")
    assert export.value.path().read_bytes().startswith(b"glTF")
    tap("Delete action")
    tap("Confirm")
    title.wait_for(state="detached")
    with page.expect_file_chooser() as picker:
        tap("Import action")
    picker.value.set_files({"name":"wink.poseme.json","mimeType":"application/json","buffer":backup})
    title.wait_for()
    tap("Edit")
    tap("Earlier 2")
    tap("#1")
    assert page.evaluate("poseme.chars[0].joints.EyeL.scale.z<.2")
    tap("Play once")
    page.locator("input.action-name").fill("Reversed")
    tap("Save action")
    page.locator(".take-title").nth(1).wait_for()
    tap("Play")
    assert page.evaluate("poseme.getMotion().clip.data.loop")
    print("Passed keyframe editing, speed, save, restart, replay, JSON backup and animated GLB")
    assert not errors, errors
    print("Passed touch controls, camera layout, two-character save/load and PNG export")
    page.close()

if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1",0), partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as playwright:
            chrome = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"),
                args=["--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader"])
            run(chrome, f"http://127.0.0.1:{server.server_port}/?debug")
            chrome.close()
        server.shutdown()
