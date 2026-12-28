"""Offline editor smoke test. Run: python tests/camera_bookmarks_test.py"""
import math
import os
from functools import partial
from http.server import ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from browser_test import WEB, QuietHandler


def run(browser, url):
    page = browser.new_page(viewport={"width": 360, "height": 760},
                            is_mobile=True, has_touch=True)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(60000)
    page.goto(url)
    touch = page.context.new_cdp_session(page)

    def button(label):
        return page.get_by_role("button", name=label, exact=True).first

    def settle():
        page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))")

    def open_camera():
        page.wait_for_function("window.poseme && !document.querySelector('#loading')")
        page.evaluate("poseme.renderer.shadowMap.enabled=false;poseme.renderer.setPixelRatio(.6)")
        button("Camera").tap()
        settle()

    def drag():
        # Stay on empty canvas, away from the character and toolbars.
        canvas = page.locator("#stage canvas").first.bounding_box()
        for event, x in [("touchStart", 16), ("touchMove", 53), ("touchMove", 82), ("touchEnd", 0)]:
            points = [{"x": canvas["x"] + x, "y": canvas["y"] + 70, "id": 1}] if x else []
            touch.send("Input.dispatchTouchEvent", {"type": event, "touchPoints": points})
        settle()

    def camera():
        # Same framing regardless of the tool sheet's height and screen orientation.
        v = page.evaluate("poseme.sceneState().view")
        d = v["dimensions"]
        fit = max(d["height"], d["width"]/v["aspect"]) / (2*math.tan(math.radians(v["fov"]/2))) + d["depth"]
        delta = [(x-t)/fit for x, t in zip(v["camera"], v["target"])]
        return [round(x, 6) for x in [*v["target"], *delta, v["fov"]]]

    open_camera()
    assert button("Save view").count(), "No camera bookmarks in Camera panel"
    button("Left").tap()
    page.locator("#panel input[type=range]").first.fill("61")
    page.evaluate("""() => {
      poseme.orbit.target.set(.17, 1.13, -.21); poseme.orbit.update();
    }""")
    settle()
    expected = camera()
    button("Save view").tap()
    button("Lock gestures").tap()
    settle()
    assert camera() == expected
    drag()
    assert camera() == expected
    assert page.evaluate("!poseme.orbit.enableZoom && !poseme.orbit.enablePan && !poseme.orbit.enableRotate")
    button("Front").tap()
    assert camera() != expected
    page.locator("#panel input[type=range]").first.fill("39")
    button("Save view").tap()
    settle()
    alt = camera()
    assert button("View 2").count() == 1
    page.evaluate("() => poseme.loadScene(poseme.sceneState())")
    open_camera()
    assert camera() == alt
    assert button("Unlock gestures").count() == 1
    scene = page.evaluate("poseme.sceneState()")
    assert "bookmarks" not in scene and "bookmarks" not in scene["view"]
    button("View 1").tap()
    settle()
    assert camera() == expected
    assert page.locator("#panel input[type=range]").first.input_value() == "61"
    assert page.evaluate("poseme.sceneState().chars") == scene["chars"]
    button("Unlock gestures").tap()
    drag()
    assert camera() != expected
    page.reload()
    open_camera()
    assert button("Lock gestures").count() == 1
    page.set_viewport_size({"width": 780, "height": 360})
    settle()
    button("View 2").tap()
    settle()
    assert camera() == alt
    assert page.evaluate("document.querySelector('#panel').scrollWidth <= document.querySelector('#panel').clientWidth")
    button("Delete view 1").tap()
    button("Confirm").tap()
    page.reload()
    open_camera()
    assert not button("View 1").count()
    assert button("View 2").count() == 1
    page.evaluate("""() => {
      localStorage.setItem('poseme.camera.v1', JSON.stringify([null, {slot:3, fov:20}]));
      Storage.prototype.setItem = () => { throw new Error("storage unavailable"); };
    }""")
    button("Camera").tap()
    open_camera()
    assert not button("View 3").count()
    button("Save view").tap()
    assert not button("View 1").count()
    assert "Could not save" in page.locator("#toast").inner_text()
    assert not errors, errors
    page.close()
    print("Passed: touch lock/unlock, save/recall, FOV and target, scene + restart, rotation, delete and storage failure.")


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(WEB))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as playwright:
            chrome = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM") or which("chromium"),
                args=["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"])
            run(chrome, f"http://127.0.0.1:{server.server_port}/?debug")
            chrome.close()
        server.shutdown()
