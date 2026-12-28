"""Check all 2.3 and 2.4 card-to-preset pairings and WebP/CSS bounds on actual panels."""
import json
import os
from functools import partial
from http.server import ThreadingHTTPServer
from threading import Thread

from browser_test import WEB, QuietHandler, sync_playwright

CHECK = """async ({type,width}) => {
  const p=poseme;
  const {motionReactions}=await import('./motion-reactions.js');
  const {release24,release25}=await import('./catalog.js');
  const items=[...motionReactions,...release24,...release25];
  const {cards}=await import('./cards.js');
  const meta=cards[type], out={type,width};
  const assert=(test,label)=>{if(!test) throw Error(type+' '+label);};
  const actor=p.chars[0];
  p.select({char:actor,quiet:true});
  const image=new Image();
  image.src='./thumbs/'+type+'-cards.webp';
  await image.decode();
  assert(meta.cols===10 && meta.rows===18 && image.width===960 && image.height===2016,'wrong sheet size');
  const canvas=Object.assign(document.createElement('canvas'),{width:96,height:112});
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const hashes=new Set();
  for(let i=0;i<174;++i) {
    ctx.clearRect(0,0,96,112);
    ctx.drawImage(image,(i%10)*96,Math.floor(i/10)*112,96,112,0,0,96,112);
    const pix=ctx.getImageData(0,0,96,112).data;
    let alpha=0;
    for(let j=3;j<pix.length;j+=4)if(pix[j]>128) alpha++;
    assert(alpha>650 && alpha<10100,'empty/full tile '+i+': '+alpha);
    hashes.add(canvas.toDataURL());
  }
  assert(hashes.size===174,'duplicate tiles');
  out.distinct=hashes.size;
  for(const kind of ['actions','poses']) {
    p.renderPanel(kind);
    const expected=new Map(items.map((x,i)=>[kind==='actions'?x.name:x.poseName,i]));
    let count=0;
    const labels=[...document.querySelectorAll('#panel .library-card')];
    assert(labels.length===Object.keys(kind==='actions'?p.actionsFor(actor):p.posesFor(actor)).length,'missing buttons');
    for(const el of labels) {
      const name=el.getAttribute('aria-label'),tile=el.querySelector('.library-preview');
      if(!expected.has(name)){assert(!tile,'unexpected image '+name);continue;}
      const i=expected.get(name);
      assert(tile && meta[kind][name]===i,'tile pairing '+name);
      const css=getComputedStyle(tile);
      const [x,y]=css.backgroundPosition.split(' ').map(parseFloat);
      const size=width<358?[39,45.5]:[48,56];
      assert(css.backgroundImage.includes('/thumbs/'+type+'-cards.webp') && css.backgroundSize==='1000% 1800%','sheet reference '+name);
      assert(Math.abs(x-100*(i%10)/9)<.002 && Math.abs(y-100*Math.floor(i/10)/17)<.002,'bad crop '+name);
      assert(parseFloat(css.width)===size[0] && parseFloat(css.height)===size[1],'wrong aspect ratio '+name);
      assert(el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1,'label overflow '+name);
      count++;
    }
    out[kind]=count;
    assert(count===174,kind+' wrong count');
    const panel=document.querySelector('#panel');
    assert(panel.scrollWidth<=panel.clientWidth+1,'horizontal overflow');
    if(width===320){
      const first=[...expected.keys()][0];
      const pick=()=>[...panel.querySelectorAll('.library-card')].find(el=>el.getAttribute('aria-label')===first);
      const preview=pick().querySelector('.library-preview').style.cssText;
      pick().click();
      if(kind==='actions') {
        assert(p.getMotion()?.name===first,'action did not start');
        const close=[...panel.querySelectorAll('button')].find(el=>el.textContent==='Cancel');
        assert(close,'missing cancel');
        close.click();
        assert(!p.getMotion(),'cancel failed');
      }
      p.closePanel();
      p.renderPanel(kind);
      const selected=pick();
      assert(selected.classList.contains('chosen'),'selection was lost '+first);
      assert(selected.querySelector('.library-preview').style.cssText===preview,'crop changed on reopen');
      out[kind+'Reopened']=true;
    }
  }
  return out;
}"""


def run(browser,url):
    p=browser.new_page(viewport={'width':360,'height':740},is_mobile=True,has_touch=True,service_workers='block')
    errors=[]
    def route(r):
        if r.request.url.startswith((url,'data:','blob:')):r.continue_()
        else:
            errors.append('external '+r.request.url)
            r.abort()
    p.route('**/*',route)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('response',lambda r:errors.append(str(r.status)+':'+r.url) if r.status>=400 and not r.url.endswith('/favicon.ico') else None)
    p.goto(url+'?debug',timeout=120000)
    p.wait_for_function("window.poseme && !document.querySelector('#loading')",timeout=120000)
    p.evaluate("poseme.renderer.shadowMap.enabled=false;poseme.renderer.setPixelRatio(.4)")
    for kind in ['biscuit','mallow','mochi','pico','mallowFemale','mochiFemale']:
        p.evaluate('''async kind=>{
            poseme.closePanel();
            await poseme.loadScene({chars:[]});
            await poseme.addCharacter(kind);
        }''',kind)
        for width,height in [(320,640),(360,740),(740,360)]:
            p.set_viewport_size({'width':width,'height':height})
            summary=p.evaluate(CHECK,{'type':kind,'width':width})
            print(json.dumps(summary),flush=True)
    assert not errors,errors
    p.close()


if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=[
                '--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage'])
            run(browser,f'http://127.0.0.1:{server.server_port}/')
            browser.close()
        server.shutdown()
