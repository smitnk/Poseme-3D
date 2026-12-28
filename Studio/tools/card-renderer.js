// Small orthographic z-buffer renderer for build-time thumbnails. Transform
// original vertices using the Three.js skin and its live joint matrices.
// No screenshot input, external render service or runtime card generation.
function makeRenderer(T,c,W,H) {
  const meshes=[];
  const ortho=new T.Matrix4().makeRotationX(.075).multiply(new T.Matrix4().makeRotationY(-.27));
  c.group.traverse(m=>{
    if(!m.isMesh||m.userData.isDot||!m.visible)return;
    const g=m.geometry, count=g.attributes.position.count;
    const color=m.material.color.clone().convertLinearToSRGB();
    const output=new Float32Array(count*4);
    const idx=g.index?.array??Uint32Array.from({length:count},(_,i)=>i);
    meshes.push({m,idx,count,color,output});
  });
  const width=W*2,height=H*2;
  const cv=Object.assign(document.createElement('canvas'),{width,height});
  const ctx=cv.getContext('2d');
  const img=new ImageData(width,height), pixels=img.data;
  const depth=new Float32Array(width*height);
  const temp=new T.Matrix4();
  return ()=>{
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const {m,output:p,count} of meshes){
      const {position,normal,skinIndex:bone,skinWeight:weight}=m.geometry.attributes;
      const mat=ortho.clone().multiply(m.matrixWorld);
      const transforms=m.isSkinnedMesh?m.skeleton.bones.map((_,j)=>
        mat.clone().multiply(m.bindMatrixInverse).multiply(
          temp.fromArray(m.skeleton.boneMatrices,j*16)
        ).multiply(m.bindMatrix).elements):[mat.elements];
      const n=bone?4:1;
      for(let i=0;i<count;i++) {
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
        const a=normal.getX(i),b=normal.getY(i),d=normal.getZ(i);
        let X=0,Y=0,Z=0,A=0,B=0,D=0;
        for(let k=0;k<n;k++) {
          const j=i*4+k,w=weight?weight.array[j]:1;
          if(!w)continue;
          const q=transforms[bone?bone.array[j]:0];
          X+=w*(q[0]*x+q[4]*y+q[8]*z+q[12]);Y+=w*(q[1]*x+q[5]*y+q[9]*z+q[13]);Z+=w*(q[2]*x+q[6]*y+q[10]*z+q[14]);
          A+=w*(q[0]*a+q[4]*b+q[8]*d);B+=w*(q[1]*a+q[5]*b+q[9]*d);D+=w*(q[2]*a+q[6]*b+q[10]*d);
        }
        const inv=1/(Math.sqrt(A*A+B*B+D*D)||1);
        const shade=.64+.38*Math.max(-.35,(-.44*A+.65*B+.62*D)*inv)+.095*(1-Math.abs(D*inv));
        const j=i*4;
        p[j]=X;p[j+1]=Y;p[j+2]=Z;p[j+3]=shade;
        if(X<minX)minX=X;if(X>maxX)maxX=X;if(Y<minY)minY=Y;if(Y>maxY)maxY=Y;
      }
    }
    const scale=.94*Math.min(width/(maxX-minX),height/(maxY-minY));
    const cx=(minX+maxX)*.5,cy=(minY+maxY)*.5;
    depth.fill(-Infinity);pixels.fill(0);
    for(const {output:p,idx,color,m} of meshes){
      const atlas=m.material.map?.image,uv=m.geometry.attributes.uv;
      for(let j=0;j<p.length;j+=4) {
        p[j]=(p[j]-cx)*scale+width*.5;p[j+1]=(cy-p[j+1])*scale+height*.5;
      }
      for(let i=0;i<idx.length;i+=3) {
        const a=idx[i]*4,b=idx[i+1]*4,d=idx[i+2]*4;
        const x=p[a],y=p[a+1],bx=p[b]-x,by=p[b+1]-y,dx=p[d]-x,dy=p[d+1]-y;
        const det=bx*dy-by*dx;
        if(Math.abs(det)<1e-6)continue;
        const x0=Math.ceil(x+Math.min(0,bx,dx)),x1=Math.floor(x+Math.max(0,bx,dx));
        const y0=Math.ceil(y+Math.min(0,by,dy)),y1=Math.floor(y+Math.max(0,by,dy));
        for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++){
          const l1=((u-x)*dy-(v-y)*dx)/det,l2=((v-y)*bx-(u-x)*by)/det,l0=1-l1-l2;
          if(l1<0||l2<0||l0<0)continue;
          const z=l0*p[a+2]+l1*p[b+2]+l2*p[d+2],j=v*width+u;
          if(z<=depth[j])continue;
          depth[j]=z;
          const shade=(l0*p[a+3]+l1*p[b+3]+l2*p[d+3])*255;
          if(atlas?.pixels&&uv){
            const coord=(fn,n)=>Math.max(0,Math.min(n-1,Math.floor((l0*uv[fn](a/4)+l1*uv[fn](b/4)+l2*uv[fn](d/4))*n)));
            const offset=4*(coord('getY',atlas.height)*atlas.width+coord('getX',atlas.width));
            for(let k=0;k<3;k++)pixels[j*4+k]=shade*atlas.pixels[offset+k]/255;
            pixels[j*4+3]=255;
            continue;
          }
          pixels[j*4]=shade*color.r;pixels[j*4+1]=shade*color.g;pixels[j*4+2]=shade*color.b;pixels[j*4+3]=255;
        }
      }
    }
    ctx.putImageData(img,0,0);
    return cv;
  };
}
