import {blank} from './face-bank.js';
const clamp=(x,min=-1,max=1)=>Math.max(min,Math.min(max,x)),mix=(a,b,t)=>a+(b-a)*t;
const eyeData=[ // height, radius, slant, pupil
 [19,15,0,1],[23,18,0,.8],[11,17,0,1],[0,16,0,0],[14,18, .48,.8],[15,17,-.44,.93],[21,18,0,.44],[20,17,-.1,1.5],[0,15,.08,0],[21,18,0,1.69],[5,17,0,.84],[19,17,0,1],[4,4,0,0],[19,19,0,0],[0,16,0,0],[17,18,-.34,.9],[14,17,.21,.96],[12,16,.28,0],[19,17,0,0]
];
// Half width, lip curve, opening, corner offset, tremor, teeth, tongue.
const lipData=[
 [17,2,0,0,0,0,0],[24,10,0,0,0,0,0],[34,13,17,0,0,1,0],[31,10,27,0,0,.29,.36],[8,0,12,0,0,0,.25],[20,-8,0,0,0,0,0],[23,-6,6,0,2,.43,.27],[30,-7,16,0,2,1,0],[28,-2,24,-4,1,.27,.35],[20,5,3,-5,0,.91,0],[10,-3,0,0,0,0,0],[4,0,9,0,1,0,0],[34,13,19,0,0,1,0],[12,3,20,0,0,0,.81],[24,-3,7,0,1.6,.93,0],[16,6,8,-5,0,.6,.29],[6,0,0,0,0,0,0],[12,0,24,0,0,.15,.4],[23,-8,23,0,1,.18,.38],[22,6,14,1,0,1,0],[5,0,0,0,2,0,0],[23,-6,10,2,1,.64,.24],[13,0,22,0,0,0,.23],[24,7,10,0,0,.96,0],[14,-2,0,-3,2,0,0],[23,0,0,0,0,0,0],[14,1,15,0,0,0,.4],[24,3,13,3,1,.3,.63],[19,-1,0,0,2.5,0,0],[13,3,0,0,-2.3,0,0],[5,2,5,0,0,0,.5],[31,-3,34,0,2,.2,.54]
];
const base=blank();
export function between(a,b,t){
 const v={...(t<.5?a:b)};
 if(a.speech===b.speech&&a.speech)v.amount=mix(a.amount??100,b.amount??100,t);
 if(a.nativeBase&&b.nativeBase)v.nativeBase=a.nativeBase.map((x,i)=>mix(x,b.nativeBase[i],t));
 for(const k in base)v[k]=['l','r','m','a'].includes(k)?(t<.5?a:b)[k]:mix(a[k],b[k],t);
 return v;
}
// Map independent controls to the Blender channels, in the actor's own frame.
export function channels(v){
 const g=clamp(v.i/100,0,1.45),d={},a=g>.2?v.a:0;
 const scale=(z,neutral=0)=>mix(neutral,z,g);
 for(const side of ['l','r']){
  const sign=side==='l'?1:-1;
  const put=(n,x)=>d[n+'.'+side.toUpperCase()]=x;
  const style=v[side],[h,w,t,r]=eyeData[style];
  const height=clamp(scale(h/19*v[side+'o']/100,1),.065,1.13);
  const width=clamp(scale(w/15,1),.28,1.08);
  const size=clamp(scale(r*v.p/100,1),0,1.48);
  const x=clamp((v.x+v[side+'x'])/100),y=clamp((v.y+v[side+'y'])/100);
  const slope=clamp(t*g,-.52,.52)*height;
  const dx=x*Math.min(g,1)*width*(.69-size*.285);
  const dy=-y*Math.min(g,1)*height*(.68-size*.287);
  put('Lid',height-1);put('Width',width-1);put('Slant',slope);
  put('Arch',clamp(1-height,0,1)*(style===14?-.28:style===8?.5:.29));
  put('IrisX',width*(size-1));put('IrisY',height*(size-1));
  put('GazeX',dx);put('GazeY',dy+sign*slope*dx*.58);
  put('Brow',clamp((height-1)*1.25+g*v[side+'b']/100-.06*g*v.skew/50*sign,-1.6,.65));
  put('Tilt',clamp(v[side+'t']*.007*g,-.68,.68));
  put('Hide',+(height<.14||size<.06));put('Close',+(height<.14||([12,17].includes(style)&&g>.4)));
  put('Heart',style===13?g:0);put('Star',+(height>.35&&g>.35&&(style===7||a===7)));
  put('Spiral',+(style===11&&height>.6&&g>.4));if(style===11&&g>.4)put('Hide',1)
 }
 const [w,c,o,k,r,t,l]=lipData[v.m],jaw=clamp(scale(o*v.open/100/24),.122,1.12);
 d.Width=clamp(scale(w*v.wide/100/30, .57),.14,1.26)-1;
 d.Jaw=jaw-1;d.Smile=clamp(scale(c*.014,.03),-.165,.215);
 d.Skew=clamp(scale(-k*.027-v.skew*.004),-.28,.28);d.Quiver=scale(r*.018);
 d.Seal=jaw<.14?.04:0;d.Teeth=+(jaw>=.18&&t>0);d.Fang=v.m===12?1:0;
 d.Tongue=+(jaw>.25&&l>0);d.Tears=+([3,9,13].includes(a)||g>.4&&(v.r===15||v.l===15));
 d.Sweat=+[2,8,9,13].includes(a);d.Shadow=+[5,10,11,14].includes(a);
 d.Drool=+(a===12||v.m===19&&g>.25);d.Streak=+[4,6,8,9].includes(a);
 d.Blush=+[1,4,8].includes(a);
 return d
}
