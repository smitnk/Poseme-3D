// Dual quaternion skinning (Kavan et al., 2007). Keep Three's CPU matrices
// intact. In the private GPU copy a rigid matrix's unused bottom row stores
// its rotation quaternion with 4 added to w as a tag. This works for shadows,
// outlines and toon passes without extra attributes or a second texture.
import {Matrix4,Quaternion,Vector3,ShaderChunk} from 'three';

function pack(s) {
  const out=s.boneTexture.image.data, src=s.boneMatrices;
  out.set(src);
  for(let i=0;i<s.bones.length*16;i+=16){
    mat.fromArray(src,i);
    mat.decompose(t,q,scale);
    const k=scale.x;
    // Standard linear blending for nonuniform stretch, shear or reflection.
    if(!(k>0) || Math.max(Math.abs(k-scale.y),Math.abs(k-scale.z))>k*.0001)continue;
    q.normalize();
    check.compose(t,q,scale);
    if(!linear.every(n=>Math.abs(check.elements[n]-src[i+n])<k*.0002))continue;
    out[i+3]=q.x;out[i+7]=q.y;out[i+11]=q.z;out[i+15]=q.w+4;
  }
}
const mat=new Matrix4(),check=new Matrix4(),t=new Vector3(),scale=new Vector3(),q=new Quaternion();
const linear=[0,1,2,4,5,6,8,9,10];
export function preserveVolume(root){
  const seen=new Set();
  root.traverse(o=>{
    const s=o.skeleton;
    if(!o.isSkinnedMesh||!s||seen.has(s))return;
    seen.add(s);
    const create=s.computeBoneTexture,update=s.update;
    s.computeBoneTexture=function(){
      create.call(this);
      this.boneMatrices=this.boneMatrices.slice();
      pack(this);
      return this;
    };
    s.update=function(){
      update.call(this);
      if(this.boneTexture)pack(this);
    };
  });
}

ShaderChunk.skinning_pars_vertex+=`
#ifdef USE_SKINNING
vec4 pmReal(inout mat4 b) {
  vec4 r=vec4(b[0].w,b[1].w,b[2].w,b[3].w-4.0);
  b[0].w=0.0;b[1].w=0.0;b[2].w=0.0;b[3].w=1.0;
  return r;
}
vec4 pmDual(vec4 r,vec3 t){
  return 0.5*vec4(t*r.w+cross(t,r.xyz),-dot(t,r.xyz));
}
vec3 pmRotate(vec4 q,vec3 p){
  return p+2.0*cross(q.xyz,cross(q.xyz,p)+q.w*p);
}
mat4 pmBlend(mat4 a,mat4 b,mat4 c,mat4 d,vec4 weights){
  bvec4 tagged=greaterThan(vec4(a[3].w,b[3].w,c[3].w,d[3].w),vec4(2.0));
  vec4 x=pmReal(a),y=pmReal(b),z=pmReal(c),w=pmReal(d);
  if((!tagged.x&&weights.x>0.0)||(!tagged.y&&weights.y>0.0)||
     (!tagged.z&&weights.z>0.0)||(!tagged.w&&weights.w>0.0))
    return weights.x*a+weights.y*b+weights.z*c+weights.w*d;
  // Use the strongest influence for hemisphere alignment, including
  // vertices whose first stored weight is zero.
  vec4 ref=weights.x>=weights.y?x:y;
  float mx=max(weights.x,weights.y);
  if(weights.z>mx) ref=z;
  if(weights.w>max(mx,weights.z)) ref=w;
  x*=dot(ref,x)<0.0?-weights.x:weights.x;
  y*=dot(ref,y)<0.0?-weights.y:weights.y;
  z*=dot(ref,z)<0.0?-weights.z:weights.z;
  w*=dot(ref,w)<0.0?-weights.w:weights.w;
  vec4 r=x+y+z+w;
  float invLen=inversesqrt(max(dot(r,r),1e-10));
  r*=invLen;
  vec4 h=invLen*(pmDual(x,a[3].xyz)+pmDual(y,b[3].xyz)+pmDual(z,c[3].xyz)+pmDual(w,d[3].xyz));
  vec3 shift=2.0*(r.w*h.xyz-h.w*r.xyz+cross(r.xyz,h.xyz));
  float k=dot(weights,vec4(length(a[0].xyz),length(b[0].xyz),length(c[0].xyz),length(d[0].xyz)));
  return mat4(vec4(pmRotate(r,vec3(k,0.,0.)),0.),vec4(pmRotate(r,vec3(0.,k,0.)),0.),
              vec4(pmRotate(r,vec3(0.,0.,k)),0.),vec4(shift,1.));
}
#endif
`;
ShaderChunk.skinbase_vertex+=`
#ifdef USE_SKINNING
if(max(max(boneMatX[3].w,boneMatY[3].w),max(boneMatZ[3].w,boneMatW[3].w))>2.0){
  mat4 pm=pmBlend(boneMatX,boneMatY,boneMatZ,boneMatW,skinWeight);
  boneMatX=pm;boneMatY=pm;boneMatZ=pm;boneMatW=pm;
}
#endif
`;
