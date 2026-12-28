import os
from pathlib import Path
from browser_test import WEB,QuietHandler,ThreadingHTTPServer,partial,Thread,sync_playwright
def test(t,url):
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.on('console',lambda e:print(e.text[:250]) if e.type=='error' else None)
    t.set_default_timeout(180000)
    t.goto(url+'?debug')
    t.wait_for_function("window.poseme && !document.querySelector('#loading')",timeout=180000)
    t.evaluate("""async()=>{
      const p=poseme;await p.loadScene({chars:[]});const c=await p.addCharacter('mochi');p.select({char:c,quiet:true});
      (await import('./salon.js')).style(c,9,'#743b2c');p.frameScene();p.renderer.shadowMap.enabled=false;
      p.renderPanel('joints'); p.select({char:c,joint:c.joints.UpperArmR});
    }""")
    t.wait_for_function('poseme.tc.size!==.73',timeout=160000)
    before=t.evaluate('poseme.tc.size')
    t.evaluate('''()=>{const p=poseme;p.camera.position.lerp(p.orbit.target,.55);p.orbit.update();p.requestRender()}''')
    t.wait_for_function('()=>poseme.tc.size>'+str(before))
    print('gizmo',before,t.evaluate('poseme.tc.size'))
    t.evaluate("""async()=>{const p=poseme,s=await import('./studio.js');s.setLook(p.chars[0],(await import('./face-bank.js')).bank[2].v);p.frameScene();p.renderPanel('actions');const clip=s.makeClip(p.chars[0],'Hello').data;clip.duration=2.5;clip.loop=false;
 const seq=['BMP','A','L','O','TH','E','BMP','U','A','I','BMP'];
 const c=p.chars[0],player=s.makeClip(c,clip);const v=(await import('./face-bank.js')).blank();
 clip.frames=seq.map((speech,i)=>{player.sample(i/(seq.length-1));const f=s.captureFrame(c);f.look={...v,speech,amount:100};return f});
 p.preview(clip);}""")
    t.locator('#scrub').fill('0.35')
    button=t.get_by_role('button',name='Export MP4')
    button.tap()
    t.get_by_role('button',name='Cancel export').tap()
    t.locator('dialog').wait_for(state='detached')
    assert t.evaluate("poseme.getMotion().t===.35")
    with t.expect_download(timeout=480000) as d:
        button.tap()
        t.wait_for_function("!document.querySelector('dialog')",timeout=480000)
        print('status',t.locator('#toast').text_content(),errors)
    d.value.save_as(os.getenv('MOVIE','test25.mp4'))
    assert t.evaluate("poseme.getMotion().t===.35 && !poseme.getMotion().playing")
    assert not errors,errors
    print('PASS video, cancel and restore')
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
            test(b.new_page(viewport={'width':830,'height':390},is_mobile=True,has_touch=True),f'http://127.0.0.1:{server.server_port}/')
            b.close()
        server.shutdown()
