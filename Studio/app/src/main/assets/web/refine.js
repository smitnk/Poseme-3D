import * as T from 'three';
// Project the actual rest surface into the local frame of the head.
// Retain the offline grid at misses and outside the digitized region.
export function refine(c,s,list){
 const ids={michelle:[0],robot:[2,3],claychibi:[1],chibigirl:[0],gorilla:[0],soldier:[0,1]}[c.type];
 if(!ids)return;
 const N=48,W=N+1,field=new Float32Array(W*W).fill(-Infinity);
 c.group.updateMatrixWorld(true);
 const local=c.joints.Head.matrixWorld.clone().multiply(s.rig.local).invert(),v=new T.Vector3();
 for(const id of ids){
  const o=list[id],g=o.geometry;
  const m=local.clone().multiply(o.matrixWorld);
  if(o.isSkinnedMesh)o.skeleton.update();
  const P=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<P.length/3;i++){
    o.getVertexPosition(i,v).applyMatrix4(m);
    P[i*3]=(v.x+1)*N/2;P[i*3+1]=(v.y+1)*N/2;P[i*3+2]=v.z
  }
  const ix=g.index?.array;
  for(let t=0;t<(ix?.length||P.length/3);t+=3){
   const a=(ix?ix[t]:t)*3,b=(ix?ix[t+1]:t+1)*3,d=(ix?ix[t+2]:t+2)*3;
   const x=P[a],y=P[a+1],u=P[b]-x,w=P[b+1]-y,h=P[d]-x,l=P[d+1]-y,det=u*l-w*h;
   if(Math.abs(det)<1e-6)continue;
   const xmax=Math.min(N,Math.max(x,P[b],P[d])),ymax=Math.min(N,Math.max(y,P[b+1],P[d+1]));
   for(let j=Math.max(0,Math.ceil(Math.min(y,P[b+1],P[d+1])));j<=ymax;j++)
   for(let i=Math.max(0,Math.ceil(Math.min(x,P[b],P[d])));i<=xmax;i++){
    const f=((i-x)*l-(j-y)*h)/det,r=((j-y)*u-(i-x)*w)/det;
    if(f<0||r<0||f+r>1)continue;
    const k=j*W+i;field[k]=Math.max(field[k],P[a+2]+f*(P[b+2]-P[a+2])+r*(P[d+2]-P[a+2]))
   }
  }
 }
 const prior=s.rig.depth;
 for(let i=0;i<field.length;i++)if(!Number.isFinite(field[i]))field[i]=prior(i%W/24-1,Math.floor(i/W)/24-1);
 const z=field.map((a,i)=>Math.max(a,...[-1,1,-W,W].map(j=>(field[i+j]??a)-.028)));
 s.rig={...s.rig,depth(x,y){
  const u=Math.max(0,Math.min(N-.001,(1+x)*24)),v=Math.max(0,Math.min(N-.001,(1+y)*24)),i=u|0,j=v|0,k=j*W+i,a=u-i,b=v-j;
  return .018+(z[k]*(1-a)+z[k+1]*a)*(1-b)+(z[k+W]*(1-a)+z[k+W+1]*a)*b
 }}
}
