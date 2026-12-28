from browser_test import WEB,QuietHandler,ThreadingHTTPServer,partial,Thread,sync_playwright,os
def check(t,url):
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.goto(url+'?debug')
    t.wait_for_function("window.poseme && !document.querySelector('#loading')",timeout=90000)
    t.evaluate("""()=>{const p=poseme,c=p.chars[0];p.renderer.setPixelRatio(.45);p.renderer.shadowMap.enabled=false;
    p.select({char:c,joint:c.joints.Hips});p.frameScene();p.requestRender()}""")
    t.wait_for_timeout(700)
    x,y=t.evaluate("""()=>{
      const p=poseme,tc=p.tc,rect=p.renderer.domElement.getBoundingClientRect();
      const pt=tc.object.getWorldPosition(new p.THREE.Vector3()).project(p.camera);
      for(let i=35;i<140;i+=4)for(let j=-12;j<=12;j+=2){
        const x=pt.x+2*i/rect.width,y=pt.y+2*j/rect.height;
        tc.pointerHover({x,y,button:0});
        if(tc.axis==='Y')return [rect.x+(x+1)*rect.width/2,rect.y+(1-y)*rect.height/2];
      }
      throw Error('Y ring missing')
    }""")
    cd=t.context.new_cdp_session(t)
    def send(kind,pts):
        cd.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[dict(x=a,y=b,id=i) for i,a,b in pts]})
    def state():return t.evaluate('[poseme.tc.dragging,poseme.orbit.enabled,poseme.tc.axis]')
    send('touchStart',[(1,x,y)])
    assert state()==[True,False,'Y'],state()
    send('touchMove',[(1,x+16,y)])
    q=t.evaluate("poseme.tc.object.quaternion.toArray()")
    send('touchStart',[(1,x+16,y),(2,x-170,y-70)])
    send('touchMove',[(1,x+16,y),(2,x-105,y-10)])
    assert t.evaluate("poseme.tc.object.quaternion.toArray()")==q
    send('touchCancel',[])
    t.wait_for_function('!poseme.tc.dragging && poseme.orbit.enabled',timeout=4000)
    assert not errors,errors
    print('PASS second finger isolation and touch cancellation',state())
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
            check(b.new_page(viewport={'width':390,'height':780},is_mobile=True,has_touch=True),f'http://127.0.0.1:{server.server_port}/')
            b.close()
        server.shutdown()
