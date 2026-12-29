import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const web=process.env.POSEME_WEB?new URL('file://'+process.env.POSEME_WEB+'/'):new URL('../app/src/main/assets/web/',import.meta.url);
registerHooks({resolve(s,ctx,next){return s==='three'?{shortCircuit:true,url:new URL('lib/three.module.min.js',web).href}:next(s,ctx)}});
const mod=s=>import(new URL(s,web));
const T=await import("three");
const {balance,hull,inside,analyse,sets}=await mod('guides.js');
const vec=(x,y=0,z=0)=>new T.Vector3(x,y,z);
const support=hull([vec(0),vec(-1,0,1),vec(-1,0,-1),vec(1,0,-1),vec(1,0,1),vec(-1,0,1)]);
assert.equal(support.length,4);assert(inside(support,vec(0)));assert(inside(support,vec(1)));assert(!inside(support,vec(1.1)));
const p={Head:vec(0,1.65),Hips:vec(0,.9),Neck:vec(0,1.4)};
for(const d of [-1,1]){
 const s=d===1?'L':'R';
 for(const [n,h] of [['Thigh',.8],['Shin',.5],['Foot',.1],['Toes',.03]])p[n+s]=vec(d*.16,h,n==='Toes'?.14:0)
}
const measure=(m=8)=>balance(p,{}, {height:1.7,soles:[.1,.1]},1,m);
assert(measure().stable);assert(Math.abs(measure().center.x)<1e-10);
p.Head.x=.52;assert(measure(32).center.x>measure().center.x);
p.FootL.y=p.ToesL.y=.34;assert(!measure().stable);assert.deepEqual(measure().feet,['R']);
p.FootR.y=p.ToesR.y=.5;assert.deepEqual(measure().polygon,[]);
const path=[0,-.25,1,1.15,1.05,1].map((x,i)=>({p:vec(x),base:vec(0),t:i/24}));
const a=analyse(path);
assert.equal(a.anticipation,.25);assert(Math.abs(a.overshoot-.15)<1e-6);
assert(a.follow>0&&a.previous>a.speed);
const keys=sets.flatMap(([,items])=>items.map(([k])=>k));
assert.equal(keys.length,new Set(keys).size);console.log('PASS',keys.length,'guides, hull, weighted shift, single support, flight, anticipation, overshoot, follow-through, deceleration')
