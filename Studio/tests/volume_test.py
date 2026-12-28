"""Measure GPU rendered area for a 50/50 two-bone twist."""
from browser_test import WEB,QuietHandler,ThreadingHTTPServer,partial,Thread,sync_playwright,os
def check(t,url):
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.on('console',lambda m:errors.append(m.text[:500]) if m.type=='error' else None)
    t.goto(url+'?debug')
    t.wait_for_function("window.poseme && !document.querySelector('#loading')",timeout=120000)
    data=t.evaluate("""async()=>{
      const {THREE:T,renderer:r}=poseme, {preserveVolume}=await import('./volume.js');
      const sc=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,5);
      camera.position.z=2;sc.background=new T.Color(0);
      const target=new T.WebGLRenderTarget(128,128);
      const pixels=new Uint8Array(128*128*4);
      function area(preserve,angle,stretch=1){
        const geo=new T.PlaneGeometry(1,1);
        geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(Array(4).fill([0,1,0,0]).flat(),4));
        geo.setAttribute('skinWeight',new T.Float32BufferAttribute(Array(4).fill([.5,.5,0,0]).flat(),4));
        const a=new T.Bone(),b=new T.Bone();
        const obj=new T.SkinnedMesh(geo,new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide}));
        obj.frustumCulled=false;obj.add(a,b);obj.bind(new T.Skeleton([a,b]));sc.add(obj);
        if(preserve)preserveVolume(obj);
        b.rotation.z=angle*Math.PI/180;b.scale.x=stretch;
        r.setRenderTarget(target);r.render(sc,camera);r.readRenderTargetPixels(target,0,0,128,128,pixels);
        r.setRenderTarget(null);sc.remove(obj);
        if(obj.skeleton.boneMatrices[15]!==1)throw Error('modified CPU matrices');
        geo.dispose();obj.material.dispose();obj.skeleton.dispose();
        return pixels.filter((v,i)=>i%4===0&&v>100).length;
      }
      const out=[area(true,0),area(false,160),area(true,160),area(true,-160),area(true,0,1.4),area(false,0,1.4)];
      target.dispose();return out;
    }""")
    print('Bind, linear, protected +160, protected -160, stretch with and without protection',data,flush=True)
    base,linear,plus,minus,stretch,ref=data
    assert not errors,errors
    assert 4000<base<4200 and linear<base*.05 and min(plus,minus)>base*.98 and max(plus,minus)<base*1.02 and stretch==ref
    print('PASS GPU volume retention and scale fallback')

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
            check(b.new_page(viewport={'width':600,'height':340},is_mobile=True,has_touch=True),f'http://127.0.0.1:{server.server_port}/')
            b.close()
        server.shutdown()
