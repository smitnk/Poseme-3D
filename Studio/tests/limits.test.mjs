import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const asset=name=>new URL('../app/src/main/assets/web/'+name,import.meta.url);
const three=asset('lib/three.module.min.js');
const {Quaternion,Vector3,MathUtils}=await import(three);
async function load(name){
  const source=(await readFile(asset(name),'utf8')).replace("from 'three'", "from '"+three.href+"'");
  return import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
}
const {guardJoint}=await load('joint-limits.js'),{jointKey}=await load('adapters.js');
const axis=new Vector3(0,1,0);
const caps={UpperArm:78,Forearm:74,Hand:55,Thigh:52,Shin:14,Foot:34};
for(const [type,file] of Object.entries({aria:'01-Aria',iris:'02-Iris',puff:'03-Puff',pip:'01-Pip',pear:'02-Pear',reed:'03-Reed',pebble:'04-Pebble',loop:'05-Loop',bento:'06-Bento',mallow:'Mallow-Mittens',mochi:'Mochi-Fingers',biscuit:'Biscuit',pico:'Pico'})){
  const bytes=await readFile(asset('models/'+file+'.glb'));
  const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  const found=new Set();
  for(const n of gltf.nodes){
    const name=jointKey(type,n.name||''),base=name.replace(/[LR]$/,'');
    if(!caps[base]||name===base)continue;
    found.add(name);
    const rest=new Quaternion().fromArray(n.rotation||[0,0,0,1]).normalize();
    const b={name,userData:{rest},quaternion:rest.clone()};
    for(const dir of [-1,1]){
      b.quaternion.copy(rest);
      for(let i=0;i<360;i++){
        b.quaternion.multiply(new Quaternion().setFromAxisAngle(axis,dir*.04));
        guardJoint(b);
        assert.ok(Math.abs(b.quaternion.length()-1)<1e-6);
        assert.ok(MathUtils.radToDeg(b.quaternion.angleTo(rest))<caps[base]+.0001);
      }
      assert.ok(Math.abs(MathUtils.radToDeg(b.quaternion.angleTo(rest))-caps[base])<.0001);
      guardJoint(b,true);
      assert.ok(b.quaternion.angleTo(rest)<1e-6);
    }
  }
  assert.equal(found.size,type==='pico'?6:12);
  console.log(type,found.size,'joints passed bidirectional twist stops and recovery');
}
