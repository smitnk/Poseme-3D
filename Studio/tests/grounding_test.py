"""Verify preset contact and scrub continuity offline using the real editor.

Optional: point POSEME_WEB at an extracted APK's assets/web directory.
"""
from functools import partial
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
from threading import Thread

from browser_test import WEB, QuietHandler, sync_playwright

if __name__ == "__main__":
    script = Path(__file__).with_name("check-grounding.js").read_text(encoding="utf-8")
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(WEB))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=[
                "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"])
            try:
                page = browser.new_page(viewport={"width": 393, "height": 830},
                                        is_mobile=True, has_touch=True)
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(f"http://127.0.0.1:{server.server_port}/?debug")
                page.wait_for_function("window.poseme && !document.querySelector('#loading')",
                                       timeout=90000)
                page.evaluate("poseme.renderer.shadowMap.enabled=false;poseme.renderer.setPixelRatio(.65)")
                print(json.dumps(page.evaluate(script), indent=2), flush=True)
                assert not errors, errors
            finally:
                browser.close()
                server.shutdown()
