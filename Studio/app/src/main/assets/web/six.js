// Clearance at rest (degrees from horizontal), palm roll and leg spread.
// The armature itself stays in the original bind space, including Loop's
// intermediate deformers. All preset deltas are in character space.
import {Quaternion,Vector3,MathUtils} from 'three';
export const profiles={
 aria:[69,0,4],iris:[70,0,5],puff:[57,0,11],
 pip:[68,78,5],pear:[63,0,3],reed:[71,0,4],pebble:[55,-9,12],loop:[70,0,4],bento:[59,0,8]
};
export function initSix(c){
 if(!Object.hasOwn(profiles,c.type))return;
 const [down,roll,spread]=profiles[c.type];
 c.group.traverse(o=>{if(o.morphTargetInfluences?.length>=39)c.faceMesh=o});
 if(!c.faceMesh)throw Error('Missing expression mesh');
 const j=c.joints,at=b=>b.getWorldPosition(new Vector3());
 const length=(a,b)=>at(j[a+'L']).distanceTo(at(j[b+'L']));
 const leg=length('Thigh','Shin')+length('Shin','Foot');
 c.six={down,roll,spread,air:MathUtils.clamp(leg/.8,.55,1.2)};
 c.expr='Neutral';
}
export function adaptSix(c,p,rotation){
 const out={...p},profile=c.six;
 if(p.UpperChest)out.Chest=rotation(p.Chest).multiply(rotation(p.UpperChest)).normalize().toArray();
 if(p.lift)out.lift=p.lift*profile.air;
 for(const side of ['L','R']){
  const sign=side==='L'?1:-1;
  for(const [joint,axis,limit] of [['UpperArm',new Vector3(sign,0,0),profile.down],['Thigh',new Vector3(0,-1,0),90-profile.spread]]){
   const key=joint+side;
   if(!p[key])continue;
   const q=rotation(p[key]),v=axis.clone().applyQuaternion(q);
   // Keep low arms clear of the flank. Leave forward and crossing gestures free.
   if(joint==='UpperArm'&&v.y<-.55&&Math.abs(v.z)<.44){
    const z=MathUtils.smoothstep(Math.abs(v.z),0,.44);
    const margin=Math.cos(limit*Math.PI/180)*(1-z);
    if(sign*v.x<margin&&sign*v.x>-.25){
     const dst=v.clone();dst.x=sign*margin;
     q.premultiply(new Quaternion().setFromUnitVectors(v,dst.normalize()));
    }
   }
   if(joint==='Thigh'&&v.y<-.6&&sign*v.x<-.08&&sign*v.x>-.32){
    const dst=v.clone();dst.x*=1-profile.spread/18;
    q.premultiply(new Quaternion().setFromUnitVectors(v,dst.normalize()));
   }
   out[key]=q.normalize().toArray();
  }
 }
 return out;
}
export function morph(c,a,b=a,f=0){
 const values=c.faceMesh.morphTargetInfluences;
 for(let i=0;i<values.length;i++)values[i]=MathUtils.lerp(a?.[i]??0,b?.[i]??0,f);
}
export function setFace(c,name){
 const mesh=c.faceMesh,dict=mesh.morphTargetDictionary;
 const weights=mesh.morphTargetInfluences;weights.fill(0);
 const aliases={Laugh:'Laughing',Curious:'Confused',Proud:'Smile',Focus:'BrowDown',Dizzy:'Confused',Suspicious:'Lid', 'Wink L':'Blink.L','Wink R':'Blink.R'};
 const key=aliases[name]||name;
 for(const k of [key,key+'.L',key+'.R'])if(Object.hasOwn(dict,k))weights[dict[k]]=1;
 c.expr=name||'Neutral';
}
export function mirrorFace(c){
 const d=c.faceMesh.morphTargetDictionary,w=c.faceMesh.morphTargetInfluences;
 for(const name of Object.keys(d)){
  const partner=name==='LookLeft'?'LookRight':name.endsWith('.L')?name.slice(0,-1)+'R':null;
  if(partner&&Object.hasOwn(d,partner)){
   const i=d[name],j=d[partner];[w[i],w[j]]=[w[j],w[i]];
  }
 }
}
