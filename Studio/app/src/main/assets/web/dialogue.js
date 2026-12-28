// SPDX-License-Identifier: CC0-1.0
// Original gesture scores over sampled Quaternius body performances (CC0).
// Each beat is a pair of arm shapes, actor's left followed by right.
// Asterisks mark the still shown in the pose library.
import { motionExtras } from './motion-extras.js';
import { openMotion } from './open-motion.js';
const bodies = new Map([...motionExtras,...openMotion].map(x=>[x.source,x]));
// Angles in degrees, in the right shoulder's character frame. The other side
// reverses yaw and roll. Grip labels are resolved by the destination rig.
const arm={
  '.':[[0,0,69],[0,17],[0,0,0],'Soft'], // rest
  a:[[-22,9,54],[-20,66,-12],[-54,4,14],'Open'], // offer
  b:[[-29,8,48],[-22,77,-21],[-41,0,7],'Soft'], // beat
  c:[[-19,16,58],[-15,104,-31],[-9,15,-8],'Soft'], // inward
  d:[[-23,36,47],[0,37,-5],[29,0,12],'Point'], // low point
  e:[[-19,43,19],[0,34,-11],[0,0,-7],'Point'], // address
  f:[[-18,8,57],[-6,36,-60],[11,0,-13],'Fist'],
  g:[[-12,34,14],[0,16,3],[-35,-13,8],'Open'], // guide
  h:[[-6,4,24],[0,15,-56],[-26,0,-22],'Open'], // lifted
  i:[[0,0,55],[0,24,-94],[0,2,-19],'Point'], // index
  j:[[-12,8,52],[-8,29,-87],[12,0,-2],'Pinch'],
  k:[[-12,9,60],[-22,64,-37],[15,8,15],'Pinch'],
  l:[[-19,19,49],[-15,66,6],[20,0,26],'Open'], // low
  m:[[-13,25,30],[-12,57,-19],[0,-2,13],'Open'],
  n:[[2,10,37],[0,20,-70],[-16,8,-6],'Peace'],
  o:[[-17,0,19],[-7,18,-15],[-45,0,10],'Open'], // broad
  p:[[-18,52,29],[-8,24,-7],[-10,-4,-63],'Open'], // halt
  q:[[0,6,38],[0,32,-69],[-64,0,-2],'Open'], // question
  r:[[-31,10,55],[-15,38,-25],[17,0,-13],'Fist'],
  s:[[-16,23,11],[-6,12,-18],[10,0,2],'Point'], // out
  t:[[-7,35,6],[0,28,-12],[26,0,7],'Open'], // high plane
  u:[[0,13,16],[0,10,-45],[0,0,-6],'Point'], // up
  v:[[-21,24,41],[-7,53,-21],[37,6,22],'Open'], // slice
  w:[[-6,18,29],[-12,37,-56],[8,6,29],'Soft'], // wrist
  x:[[-25,22,47],[-18,64,-9],[0,4,13],'Fist'],
  y:[[-20,8,54],[-9,73,-23],[-45,3,-7],'Point'],
  z:[[-18,17,27],[0,29,14],[50,0,18],'Open'] // spread down
};
const sources={
  T:'UAL1/Idle_Talking_Loop', S:'UAL1/Sitting_Talking_Loop',
  N:'UAL1/Sitting_Nodding_Loop', Y:'UAL2/Yes', D:'UAL2/Idle_No_Loop',
  G:'UAL1/Counter_Give', E:'UAL1/Counter_Show', A:'UAL1/Counter_Angry',
  R:'UAL2/Surprise', W:'UAL1/Idle_Tired_Loop'
};
export const dialogue=[];
function line(code,expr,duration,name,poseName,score){
  const origin=sources[code], src=bodies.get(origin);
  const beats=['..',...score.split(' '),'..'];
  const poseIndex=beats.findIndex(x=>x.endsWith('*'));
  const frames=beats.map((beat,i)=>{
    const t=i/(beats.length-1);
    const p={...src.frames[Math.round(t*(src.frames.length-1))],hands:[],
      expr:i===0||i===beats.length-1?'Neutral':expr};
    for(const [j,side] of ['L','R'].entries()){
      const [upper,fore,hand,grip]=arm[beat[j]];
      const mirror=([x,y,z=0])=>j?[x,y,z]:[x,-y,-z];
      p['UpperArm'+side]=mirror(upper);
      p['Forearm'+side]=mirror(fore);
      p['Hand'+side]=mirror(hand);
      p.hands.push(grip);
    }
    return p;
  });
  const seated=code==='S'||code==='N';
  dialogue.push({name,poseName,source:'Dialogue/'+name,origin,category:'Dialogue',
    tags:'talk talking speak speaking conversation hand gestures dialogue explain speech '+(seated?'seated sitting chair':'standing'),
    duration,poseIndex,frames,loop:false,acting:true});
}
// Explanations and demonstrations.
line('T','Focus',2.4,'Trace a rising graph','Climbing trend','.d .e .u* .i');
line('E','Curious',2.7,'Draw a downward slope','Falling trend','u. t. e. d.* l.');
line('G','Happy',2.6,'Offer a solution','Solution held out','cc ca cm* mm ll');
line('T','Curious',2.9,'Map out a route','Midway turn','.i .s .e ge* gs');
line('E','Focus',3.3,'Divide into sections','Section divider','am av* al ov ol');
line('T','Happy',2.4,'Build up layers','Stacking another layer','ll ml mt* tt');
line('T','Surprised',2.6,'Show sudden expansion','Bursting outward','kk jj oo* zz');
line('E','Focus',2.8,'Narrow the choices','Closing the gap','oo gg mm kk*');
line('G','Curious',2.8,'Outline a rectangle','Upper corners','ll mm tt* oo zz');
line('T','Focus',2.7,'Connect two ideas','Joining the ideas','s. ss ee yy*');
line('T','Happy',3.1,'Describe a wave','Crest of the wave','.l .m .t* .m .z');
line('G','Focus',2.8,'Underline a word','Line beneath the word','ad ae* as ad');
line('E','Curious',2.9,'Mark the boundaries','Far boundary','d. s. sd ss* zz');
line('T','Focus',2.5,'Demonstrate a twist','Wrist turn','rr xx xr* rx');
line('G','Happy',2.6,'Show how to lift','Lift with both hands','ll xx rr* aa');
line('T','Curious',2.3,'Show a tiny gap','Finger spacing','a. ak aj* ab');
line('T','Focus',2.5,'Explain a sequence','Next item in order','ia ya* na yd');
line('E','Happy',3.2,'Tour the room','Inviting room sweep','g. o. om og* .o');
// Turn-taking, questions and responses.
line('Y','Happy',2.1,'Pass the floor','Your turn to speak','.c .a .g* .l');
line('T','Curious',2.4,'Ask for a volunteer','Volunteer signal','a. h. ha* qa');
line('D','Suspicious',2.5,'Request clarification','Detail in doubt','.j qj* qk aa');
line('Y','Happy',2.2,'Acknowledge a speaker','I hear you','.a .h .w* .a');
line('D','Curious',2.9,'Ask who said that','Searching for speaker','q. qe* es .q');
line('W','Sleepy',2.5,'Ask for a break','Pause request','ll lp* lc ll');
line('R','Surprised',2.3,'Ask if it was you','Was it me','qq qc cc* ca');
line('T','Happy',2.8,'Introduce a colleague','Introducing my guest','c. a. ga* oa');
line('Y','Focus',2.5,'Promise to follow up','My promise','cf ci* ce ca');
line('D','Suspicious',2.7,'Decline an offer','Polite refusal','a. p. pl* ll');
line('Y','Happy',2.2,'Thank the group','Heartfelt thanks','aa ac cc ca*');
line('T','Happy',2.8,'Call everyone closer','Gather around','oo ww* aa cc');
line('D','Curious',2.4,'Ask which direction','Which way now','sq* qq qs aa');
line('Y','Focus',2.3,'Confirm a deadline','Agreed deadline','ai ad* ax al');
line('T','Happy',2.8,'Invite applause','Encouraging the room','aa qq hh* qq');
line('T','Focus',2.6,'Repeat for emphasis','Second emphasis','cb cl cb cv* cl');
line('G','Happy',2.8,'Conclude the meeting','Closing remarks','aa mm zz* ll');
// Strong reactions.
line('A','Angry',2.2,'Demand an answer','Answer me now','fr fe* fd ff');
line('D','Angry',2.3,'Reject an accusation','Firm denial','cc pp* gp ll');
line('A','Angry',2.6,'Lay down the rules','Final warning','if vf* lf if');
line('W','Sleepy',3.4,'Give up explaining','Out of patience','ba qq oz* ll');
line('R','Surprised',2.4,'Warn of danger','Danger ahead','hh pe* ps pp');
line('D','Focus',2.9,'Calm the room','Settle down','pp mm ll mp ml*');
line('A','Angry',2.1,'Object to the speaker','Objection raised','rf uf* ef rr');
line('T','Laugh',2.9,'Tell the punchline','Comic reveal','jk ca oo oh* aa');
line('Y','Laugh',2.9,'Laugh and point back','Amused response','rc ec* sc cc');
line('R','Happy',2.7,'Announce good news','Big announcement','ff ii ho* hh');
// Seated conversation.
line('S','Focus',2.6,'Brief the team','Seated briefing','la le lv* ll');
line('N','Happy',2.5,'Agree across the desk','Seated approval','a. ac* aa ll');
line('S','Curious',2.8,'Query a figure','Number in question','dd dj* dk aa');
line('S','Focus',2.7,'Review two items','Second agenda item','il id nl* nd');
line('N','Happy',2.4,'Accept a suggestion','Seated acceptance','lm am* ac ll');
line('S','Suspicious',2.9,'Challenge a detail','Seated challenge','kk jq* ja ll');
line('S','Happy',3.1,'Share a memory','Remembering together','ca cg co* aa cc');
line('N','Curious',2.4,'Ask the next speaker','Next speaker seated','la lg* lm ll');
line('S','Focus',3.2,'Summarize at the desk','Seated summary','vm mv aa ml ll*');
