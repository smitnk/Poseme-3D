import assert from 'node:assert/strict';
import {shared, release25} from '../app/src/main/assets/web/catalog.js';
const bodyKeys=['UpperArmL','ForearmL','HandL','UpperArmR','ForearmR','HandR','hands'];
const signature=p=>JSON.stringify(bodyKeys.map(k=>p[k]));
const seen=new Set(shared.filter(e=>!release25.includes(e)).map(e=>JSON.stringify(e.frames.map(signature))));
const stills=new Set();
assert.equal(release25.length,54);
for(const e of release25){
  const sequence=JSON.stringify(e.frames.map(signature));
  const pose=signature(e.frames[e.poseIndex]);
  assert(!seen.has(sequence),'repeated arm sequence '+e.name);
  assert(!stills.has(pose),'repeated hand pose '+e.poseName);
  assert(e.frames.length<=8 && e.frames.every(f=>f.hands.length===2));
  assert(shared.some(entry=>entry.source===e.origin));
  seen.add(sequence);
  stills.add(pose);
}
console.log('PASS',release25.length,'distinct gesture scores and hand poses');
