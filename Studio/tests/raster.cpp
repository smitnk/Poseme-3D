// Smoke test the actual deformed triangle buffers and local head depth
// at three different azimuths. No texture or thumbnail input.
#include <cstdio>
#include <cmath>
#include <vector>
#include <algorithm>
#include <set>
#include <cassert>
using namespace std;
constexpr int W=96,H=96;
struct V {float x,y,z;};
struct Tri{unsigned a,b,c;};
template<class T> vector<T> load(int n){
 vector<T> p(n);assert(fread(p.data(),sizeof(T),n,stdin)==size_t(n));return p;
}
int main(){
 unsigned meta[3];
 while(fread(meta,4,3,stdin)==3){
  int n=meta[0],m=meta[1],k=meta[2];
  auto tri=load<Tri>(m);auto colors=load<V>(n);auto head=load<V>(33*33);
  int start=tri.size();
  for(int i=0;i<32;++i)for(int j=0;j<32;++j){
   unsigned a=n+33*i+j;
   tri.push_back({a,a+1,a+33});tri.push_back({a+33,a+1,a+34});
  }
  int minpix=W*H;set<unsigned long long> frames;
  for(int e=0;e<k;e++){
   auto p=load<V>(n);p.insert(p.end(),head.begin(),head.end());
   for(float theta:{-.66f,0.f,.66f}){
    float a=cos(theta),b=sin(theta);
    auto q=p;
    for(auto &v:q){
     float z=v.z-head[544].z+.36f,x=v.x;
     v.x=48+38*(a*x+b*z);v.y=48-38*v.y;v.z=a*z-b*x;
     assert(isfinite(v.x)&&isfinite(v.y)&&isfinite(v.z));
    }
    vector<float> zbuf(W*H,-99);vector<int> pix(W*H,0);
    int t=0;
    for(auto f:tri){
     auto A=q[f.a],B=q[f.b],C=q[f.c];float dx=B.x-A.x,dy=B.y-A.y,ex=C.x-A.x,ey=C.y-A.y,D=dx*ey-dy*ex;
     bool face=t++<start;if(fabs(D)<1e-6)continue;
     int val=0;if(face){auto rgb=colors[f.a];val=1+int(rgb.x*255)+256*int(rgb.y*255)+65536*int(rgb.z*255);}
     int x1=max(0,int(ceil(min({A.x,B.x,C.x})))),x2=min(W-1,int(floor(max({A.x,B.x,C.x}))));
     int y1=max(0,int(ceil(min({A.y,B.y,C.y})))),y2=min(H-1,int(floor(max({A.y,B.y,C.y}))));
     for(int y=y1;y<=y2;y++)for(int x=x1;x<=x2;x++){
      float u=((x-A.x)*ey-(y-A.y)*ex)/D,v=((y-A.y)*dx-(x-A.x)*dy)/D;
      if(u<0||v<0||u+v>1)continue;
      int i=y*W+x;float z=A.z+(B.z-A.z)*u+(C.z-A.z)*v;
      if(z>zbuf[i]){zbuf[i]=z;pix[i]=val;}
     }
    }
    int count=0;unsigned long long hash=5381;
    for(int v:pix){if(v)count++;hash=hash*33+v;}
    minpix=min(count,minpix);frames.insert(hash);
   }
  }
  printf("%d angles, %zu unique images, min visible pixels %d\n",k*3,frames.size(),minpix);fflush(stdout);
 }
}
