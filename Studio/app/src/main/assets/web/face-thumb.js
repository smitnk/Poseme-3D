import * as T from 'three';
import {setLook} from './face-surface.js';
const targets=new Map();
export function renderFace(renderer,scene,c,v,cv,angle=0){
 if(!c.surface)return;
 const size=cv.width;
 if(!targets.has(size)){
  const rt=new T.WebGLRenderTarget(size,size);rt.texture.colorSpace=T.SRGBColorSpace;targets.set(size,rt)
 }
 const rt=targets.get(size),prev=renderer.getRenderTarget(),look=c.look,tween=c.faceTween,hidden=[];
 const shadow=renderer.shadowMap.autoUpdate;
 try{
  renderer.shadowMap.autoUpdate=false;
  for(const o of scene.children)if(o!==c.group&&!o.isLight&&o.visible){hidden.push(o);o.visible=false}
  for(const o of c.dots)if(o.visible){hidden.push(o);o.visible=false}
  setLook(c,v);c.group.updateMatrixWorld(true);
  const m=c.joints.Head.matrixWorld.clone().multiply(c.surface.rig.local);
  const {depth}=c.surface.rig,ctr=new T.Vector3(0,0,depth(0,0)-.55).applyMatrix4(m);
  const size=Math.max(new T.Vector3().setFromMatrixColumn(m,0).length(),new T.Vector3().setFromMatrixColumn(m,1).length())*1.42;
  const cam=new T.OrthographicCamera(-size,size,size,-size,.001,30);
  cam.up.set(0,1,0).transformDirection(m);
  cam.position.set(Math.sin(angle),0,Math.cos(angle)).transformDirection(m).multiplyScalar(size*5).add(ctr);
  cam.lookAt(ctr);renderer.setRenderTarget(rt);renderer.render(scene,cam);
  const n=cv.width,px=new Uint8Array(n*n*4),ctx=cv.getContext('2d'),img=ctx.createImageData(n,n);
  renderer.readRenderTargetPixels(rt,0,0,n,n,px);
  for(let y=0;y<n;y++)img.data.set(px.subarray((n-1-y)*4*n,(n-y)*4*n),4*n*y);
  ctx.putImageData(img,0,0)
 }finally{
  setLook(c,look);c.faceTween=tween;renderer.shadowMap.autoUpdate=shadow;
  hidden.forEach(o=>o.visible=true);renderer.setRenderTarget(prev)
 }
}
