import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const asset = file => new URL('../app/src/main/assets/web/'+file,import.meta.url);
const sha = data => createHash('sha256').update(data).digest('hex');
assert.equal(sha(await readFile(asset('models/Biscuit.glb'))),'8d02d8398327205b3b7a1b0781c4a3e70e644f601889c5d3c68dd9fddec8690f');
const {shared:motionPack,catalog,release24,release25}=await import(asset('catalog.js'));
const {motionReactions}=await import(asset('motion-reactions.js'));
const v22=JSON.parse(await readFile(new URL('studio22-catalogue.json',import.meta.url),'utf8'));
const {picoPack}=await import(asset('pico-pack.js'));
// Read names from the actual Studio 2.2 APK rather than re-deriving them
// from the runtime we're testing. A removed clip must not count as "new".
assert.equal(v22.selected.length,150,'2.2 source fixture');
assert.equal(motionReactions.length,16,'2.3 selection');
assert.equal(motionPack.length,v22.selected.length+motionReactions.length+release24.length+release25.length,'shared selection');
assert.equal(picoPack.length,10,'Pico exclusives');
const all=motionPack.concat(picoPack);
const original=new Set(v22.selected);
const fresh=motionPack.filter(x=>!original.has(x.source));
assert.deepEqual(new Set(fresh),new Set([...motionReactions,...release24,...release25]),'missing/renamed 2.2 track or disconnected new clips');
assert.equal(new Set(all.map(x=>x.source)).size,all.length,'source track collision');
for(const [type,extra] of Object.entries(v22.extras)){
  const index=catalog({type});
  assert.equal(index.entries.length,type==='pico'?all.length:motionPack.length,type+' pack count');
  for(const entry of [...motionReactions,...release24,...release25]){
    assert.ok(![...v22.common.poses,...extra.poses].includes(entry.poseName),'2.2 pose collision: '+entry.poseName);
    assert.ok(![...v22.common.actions,...extra.actions].includes(entry.name),'2.2 action collision: '+entry.name);
    assert.equal(index.byName[entry.name],entry,type+' missing reaction '+entry.name);
    assert.equal(index.byPose[entry.poseName],entry,type+' missing pose '+entry.poseName);
    assert.equal(index.poses[entry.poseName],entry.frames[entry.poseIndex],type+' unlinked source frame');
  }
}

for(const key of ['name','poseName']) {
  assert.equal(new Set(all.map(item=>item[key].trim().toLowerCase())).size,all.length,key+' collisions');
}
const poseHashes=new Set(),clipHashes=new Set();
for(const {name,poseName,category,frames,duration,source,poseIndex,acting} of all) {
  assert.ok(category && source && name.trim() && poseName.trim() && name.length<=48 && poseName.length<=48,name+' header');
  assert.ok(frames.length>=2 && frames.length<=60 && duration>=.1 && duration<=120,name+' invalid range');
  assert.ok(Number.isInteger(poseIndex) && frames[poseIndex],name+' bad pose');
  const hashes=frames.map(frame=>{
    const normalized=Object.keys(frame).sort().map(k=>{
      const q=frame[k];
      if(acting && ['hands','expr'].includes(k)) return [k,q];
      if(acting && k!=='lift' && q.length<=3){assert.ok(q.every(Number.isFinite));return [k,...q];}
      if(k==='lift'){assert.ok(Number.isFinite(q));return +q.toFixed(4);}
      assert.ok(Array.isArray(q) && q.length===4 && Math.abs(Math.hypot(...q)-1)<1e-3,name+' bad rotation: '+k);
      return [k,...q.map(x=>+(x*(q[3]<0?-1:1)).toFixed(4))];
    });
    return sha(JSON.stringify(normalized));
  });
  assert.ok(new Set(hashes).size>=2,name+' static');
  poseHashes.add(hashes[poseIndex]); clipHashes.add(sha(hashes.join('')));
}
assert.equal(poseHashes.size,all.length,'duplicated poses');
assert.equal(clipHashes.size,all.length,'duplicated clips');
console.log('Verified exact Biscuit; '+motionPack.length+' shared action/pose pairs ('+fresh.length+' new), '+picoPack.length+' Pico extras, '+all.length+' distinct source tracks.');
