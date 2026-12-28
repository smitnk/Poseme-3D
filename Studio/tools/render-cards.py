"""Render each pose and its corresponding action card from the actual posed skin.

Run after changing assets or a converter. Python Playwright + Chromium/WebGL 2.
A sprite atlas per rig avoids hundreds of tiny requests in Android WebView.
"""
import base64, json, os, sys
from pathlib import Path
from functools import partial
from threading import Thread
from http.server import ThreadingHTTPServer
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tests"))
from browser_test import QuietHandler, sync_playwright, WEB

def generate(page, rig):
    if rig == 'biscuit':
        thumb = page.evaluate("rig=>poseme.makeThumb(rig)",rig)
        (WEB/'thumbs/biscuit.png').write_bytes(base64.b64decode(thumb.split(',')[1]))
    renderer=Path(__file__).with_name("card-renderer.js").read_text()
    result=page.evaluate("""async ([type,limit])=>{
    """ + renderer + """
    const {scene,renderer,THREE:T,loadScene,addCharacter,posesFor,actionsFor}=poseme;
    const {poseRig,makeClip,applyFrame,captureFrame}=await import('./studio.js');
    const {catalog}=await import('./catalog.js');
    await loadScene({chars:[]});
    const c=await addCharacter(type);
    c.dots.forEach(d=>d.visible=false);
    const tab=catalog(c);
    const tiles=Object.entries(posesFor(c)).map(([poseName,pose])=>({poseName,pose,name:tab.byPose[poseName]?.name}));
    for (const name of Object.keys(actionsFor(c))) if(!tab.byName[name]) tiles.push({name});
    if(limit)tiles.splice(limit);
    const W=96,H=112,cols=12,rows=Math.ceil(tiles.length/cols);
    const atlas=Object.assign(document.createElement('canvas'),{width:cols*W,height:rows*H});
    const ctx=atlas.getContext('2d');
    const draw=makeRenderer(T,c,W,H), initial=captureFrame(c);
    ctx.imageSmoothingQuality='high';
    const poses={}, actions={};
    for (const [i,{poseName,pose,name}] of tiles.entries()){
      applyFrame(c,initial);
      if(pose) { poseRig(c,pose); poses[poseName]=i; }
      else makeClip(c,name).sample(.32);
      if(name) actions[name]=i;
      c.group.updateMatrixWorld(true);
      c.group.traverse(o=>o.isSkinnedMesh && o.skeleton.update());
      ctx.drawImage(draw(),(i%cols)*W,Math.floor(i/cols)*H,W,H);
      if(i%50===0)console.log(type+': '+(i+1)+'/'+tiles.length);
    }
    return {png:atlas.toDataURL('image/webp',.88),meta:{poses,actions,cols,rows}};
    }""",[rig,int(os.getenv("RENDER_LIMIT",0))])
    out=Path(os.environ.get('RENDER_OUT',WEB/'thumbs'))
    (out/(rig+'-cards.webp')).write_bytes(base64.b64decode(result['png'].split(',')[1]))
    return result['meta']

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage'])
            page=browser.new_page(viewport={'width':390,'height':830})
            page.on('pageerror',lambda e: print(str(e),flush=True))
            page.on('console',lambda m: print(m.text[:100],flush=True) if m.type=='log' else None)
            page.goto('http://127.0.0.1:%s/index.html?debug'%server.server_port)
            page.wait_for_function('window.poseme && !document.querySelector("#loading")',timeout=60000)
            meta={}
            for name in (sys.argv[1:] or ['biscuit','mallow','mochi','pico']):
                meta[name]=generate(page,name)
            if not sys.argv[1:]:
                (WEB/'cards.js').write_text('// Rendered by tools/render-cards.py\nexport const cards='+json.dumps(meta,separators=(',',':'))+';\n')
            browser.close()
        server.shutdown()
