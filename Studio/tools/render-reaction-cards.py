"""Rebuild the six 2.3–2.5 WebP preview sheets from the shipped rig skins.

Each action and its matched pose share one card, located by release-manifest
order. Existing Studio, older shared and Pico-only entries remain text-only.
Prerequisites: Chromium and Python Playwright. Run after the motion importer.
"""
import base64
import json
import os
import sys
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tests'))
from browser_test import WEB, QuietHandler, sync_playwright

RENDERER = Path(__file__).with_name('card-renderer.js').read_text(encoding='utf-8')
SHEET = """async type=>{
""" + RENDERER + """
  const {THREE:T,loadScene,addCharacter}=poseme;
  const {poseRig,applyFrame,captureFrame}=await import('./studio.js');
  const {motionReactions:old}=await import('./motion-reactions.js');
  const {release24,release25}=await import('./catalog.js');
  const motionReactions=[...old,...release24,...release25];
  const {catalog}=await import('./catalog.js');
  await loadScene({chars:[]});
  const c=await addCharacter(type);
  c.dots.forEach(d=>d.visible=false);
  const active=catalog(c), base=captureFrame(c);
  const W=96,H=112,cols=10,rows=Math.ceil(motionReactions.length/cols);
  const canvas=Object.assign(document.createElement('canvas'),{width:cols*W,height:rows*H});
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingQuality='high';
  const draw=makeRenderer(T,c,W,H),poses={},actions={};
  for(const [index,item] of motionReactions.entries()) {
    if(active.byPose[item.poseName]!==item || active.byName[item.name]!==item)
      throw Error('Disconnected preset: '+item.name);
    applyFrame(c,base);
    poseRig(c,active.poses[item.poseName]);
    c.group.updateMatrixWorld(true);
    c.group.traverse(o=>o.isSkinnedMesh && o.skeleton.update());
    ctx.drawImage(draw(),(index%cols)*W,Math.floor(index/cols)*H,W,H);
    poses[item.poseName]=index;
    actions[item.name]=index;
  }
  return {data:canvas.toDataURL('image/webp',.90),meta:{poses,actions,cols,rows}};
}"""


def render(page, actor):
    result=page.evaluate(SHEET,actor)
    meta=result['meta']
    assert len(meta['actions']) == len(meta['poses']) == 174
    assert result['data'].startswith('data:image/webp;base64,')
    image=base64.b64decode(result['data'].split(',')[1])
    assert image[0:4]==b'RIFF' and image[8:12]==b'WEBP'
    return image,meta


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=[
                '--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage'])
            page=browser.new_page(viewport={'width':360,'height':720})
            url='http://127.0.0.1:%s/'%server.server_port
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith((url,'blob:','data:')) else r.abort())
            page.goto(url+'?debug')
            page.wait_for_function("window.poseme && !document.querySelector('#loading')",timeout=120000)
            page.evaluate("poseme.renderer.shadowMap.enabled=false;poseme.renderer.setPixelRatio(.4)")
            output={}
            for actor in (sys.argv[1:] or ['biscuit','mallow','mochi','pico','mallowFemale','mochiFemale']):
                if actor.endswith('Female'):
                    thumb=page.evaluate('rig=>poseme.makeThumb(rig)',actor)
                    (WEB/'thumbs'/(actor+'.png')).write_bytes(base64.b64decode(thumb.split(',')[1]))
                output[actor]=render(page,actor)
                print(actor,len(output[actor][0]),'bytes',flush=True)
            browser.close()
        server.shutdown()
    meta=json.loads((WEB/'cards.js').read_text().split('export const cards=')[1].strip().rstrip(';')) if sys.argv[1:] else {}
    for actor,(image,info) in output.items():
        (WEB / 'thumbs' / (actor+'-cards.webp')).write_bytes(image)
        meta[actor]=info
    (WEB/'cards.js').write_text('// Rendered by tools/render-reaction-cards.py\nexport const cards='+
        json.dumps(meta,separators=(',',':'))+';\n',encoding='utf-8')
