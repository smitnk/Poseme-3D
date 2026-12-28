// Pose names and action names share a reference to the same imported samples.
// Never rewrite a source frame when adapting it to a particular body.
import { motionPack } from './motion-pack.js';
import { motionExtras } from './motion-extras.js';
import { picoPack } from './pico-pack.js';
import { motionReactions } from './motion-reactions.js';
import { everyday } from './everyday.js';
import { openMotion } from './open-motion.js';
export const release24 = [...everyday,...openMotion];
import { dialogue } from './dialogue.js';
export const release25=dialogue;
export const shared = [...motionPack, ...motionExtras, ...motionReactions,...release24,...release25];
export const newMotion = new Set(motionReactions);
function index(entries) {
  const poses={}, actions={}, byName={}, byPose={};
  for(const entry of entries) {
    const {name,poseName,poseIndex,frames,duration}=entry;
    poses[poseName]=frames[poseIndex];
    actions[name]=[duration,...frames];
    byName[name]=byPose[poseName]=entry;
  }
  return {entries,poses,actions,byName,byPose};
}
const people=index(shared), robot=index([...shared,...picoPack]);
export const catalog=c=>c.type==='pico'?robot:people;

// CC BY clips retain their source and changes after renaming a saved action.
export function motionAttribution(source) {
  if (typeof source!=='string' || !/^100STYLE\/[A-Za-z0-9_]+$/.test(source) ||
      !shared.some(entry=>entry.source===source)) return undefined;
  return { source, track:source.slice('100STYLE/'.length), title:'The 100STYLE Dataset',
    author:'Ian Mason', url:'https://www.ianxmason.com/100style/',
    license:'https://creativecommons.org/licenses/by/4.0/',
    changes:'Trimmed and reoriented; horizontal travel removed; sampled and retargeted to the character.' };
}
