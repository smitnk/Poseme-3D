"""Long gizmo drags and action heading on the four bundled rigs."""
from browser_test import WEB,QuietHandler,ThreadingHTTPServer,partial,Thread,sync_playwright,os
def check(t,url):
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.goto(url+'?debug')
    t.wait_for_function("window.poseme && !document.querySelector('#loading')",timeout=120000)
    t.evaluate("""()=>{poseme.renderer.setPixelRatio(.4);poseme.renderer.shadowMap.enabled=false}""")
    for name in ['mallow','biscuit','mochi','pico']:
        result=t.evaluate("""async name=>{
         const p=poseme,T=p.THREE,tc=p.tc;
         p.closePanel();await p.loadScene({chars:[]});
         const c=await p.addCharacter(name),b=c.joints.Hips||c.joints.Body||c.joints.Root;
         p.select({char:c,joint:b});p.frameScene();
         const view=()=>p.camera.position.clone().sub(p.orbit.target).normalize();
         p.scene.updateMatrixWorld(true);p.camera.updateMatrixWorld(true);
         const node=b.getWorldPosition(new T.Vector3()).project(p.camera);
         tc.axis='Y';tc.pointerDown({x:node.x,y:node.y,button:0});
         if(!tc.dragging)throw Error('failed drag '+JSON.stringify([name,tc.object?.name,tc.mode,tc.axis]));
         const start=b.quaternion.clone();
         let worst=0,prev=start.clone(),pos=0,forward=0;
         function drag(dx){
            pos+=dx;
            tc.pointerMove({x:node.x+2*pos/p.renderer.domElement.clientWidth,y:node.y,button:-1});
            worst=Math.max(worst,prev.angleTo(b.quaternion));prev.copy(b.quaternion);
         }
         for(let i=0;i<160;i++)drag(5);
         forward=start.angleTo(b.quaternion);drag(-6);
         const back=start.angleTo(b.quaternion);drag(400);tc.pointerUp(null);
         if(worst>.141||(name!=='biscuit'&&(forward<1||back>=forward)))throw Error(JSON.stringify({name,worst,forward,back}));
         p.select({char:c,quiet:true});p.applyPreset(c,'Idle');
         b.quaternion.copy(b.userData.rest);b.rotateY(.79);
         c.group.rotation.y=.2;
         p.camera.position.sub(p.orbit.target).applyAxisAngle(new T.Vector3(0,1,0),.55).add(p.orbit.target);p.orbit.update();
         const q=j=>j.userData.frame.clone().multiply(j.quaternion).multiply(j.userData.rest.clone().invert()).multiply(j.userData.frame.clone().invert());
         function base(){
            const root=c.joints.Root;
            const r=q(root);if(b!==root)r.multiply(q(b));return r.normalize()
         }
         const yaw=()=>{const r=base();return new T.Quaternion(0,r.y,0,r.w).normalize()};
         const from=yaw(),cam=view(),actor=c.group.quaternion.clone(),saved=b.quaternion.clone();
         const action='Lose the catch';
         p.preview(action);const m=p.getMotion();m.playing=false;
         const diff=from.angleTo(yaw());
         if(diff>1e-5)throw Error('heading '+diff);
         let relative;
         for(const at of [0,.25,.55,.98,1,0]){
           m.raw.sample(at);const raw=base();m.clip.sample(at);
           const delta=base().multiply(raw.invert());
           relative??=delta;
           if(delta.angleTo(relative)>1e-5||view().angleTo(cam)>1e-5||actor.angleTo(c.group.quaternion)>1e-5)throw Error('motion drift')
         }
         const data=m.clip.data;p.finishMotion(false);
         if(!saved.equals(b.quaternion))throw Error('cancel '+JSON.stringify([saved,b.quaternion]));
         p.preview(data);const replay=from.angleTo(yaw());p.finishMotion(false);
         if(replay>1e-5)throw Error('replay drift');
         return {worstDegrees:worst*180/Math.PI,headingError:diff,replay}
        }""",name)
        print(name,result,flush=True)
    assert not errors,errors
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(WEB))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
            check(b.new_page(viewport={'width':860,'height':396},is_mobile=True,has_touch=True),f'http://127.0.0.1:{server.server_port}/')
            b.close()
        server.shutdown()
