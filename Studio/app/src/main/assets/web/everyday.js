// Character-space acting keys. The rig adapter folds hip and shoulder controls
// into Biscuit's skeleton and converts a stride to a bank on Pico's roller.
export const everyday=[];
const idle={UpperArmL:[0,0,-69],UpperArmR:[0,0,69],ForearmL:[0,-15],ForearmR:[0,15],expr:'Neutral',hands:['Soft','Soft'],ShoulderL:[0,0,0,1]};
const key=(base,changes)=>({...base,...changes});
function mirror(p){
  const out={};
  for(const [k,v] of Object.entries(p)){
    if(k==='hands')out.hands=[v[1],v[0]];
    else if(!Array.isArray(v))out[k]=v;
    else out[k.replace(/[LR]$/,s=>s==='L'?'R':'L')]=v.length===4?v:[v[0],-v[1]||0,-v[2]||0];
  }
  return out;
}
function group(category,tags){
  return (name,poseName,duration,frames,poseIndex=1,loop=true)=>{
    everyday.push({category,tags,name,poseName,duration,frames,poseIndex,loop,source:'Poseme Studio/'+name,acting:true});
  };
}
const talk=group('Conversation','talk talking hands gesture dialogue speech explain');
const palm=key(idle,{UpperArmR:[-24,9,54],ForearmR:[-24,63,-12],HandR:[-45,5,18],Head:[0,-9,6],expr:'Curious',hands:['Soft','Open']});
const beat=key(palm,{Head:[9,-4],ForearmR:[-28,78,-22],HandR:[-33,0,6],expr:'Happy'});
const both=key(palm,{UpperArmL:[-23,0,-54],ForearmL:[-23,-69,12],HandL:[-41,2,-18],Head:[-6],hands:['Open','Open']});
const wide=key(both,{UpperArmR:[-21,0,28],UpperArmL:[-21,0,-28],ForearmR:[-12,36],ForearmL:[-12,-36],expr:'Surprised'});
const point=key(idle,{UpperArmR:[-18,47,14],ForearmR:[0,28,-9],Head:[0,-23],hands:['Soft','Point'],expr:'Focus'});
const count=key(beat,{UpperArmR:[0,0,56],ForearmR:[0,26,-97],HandR:[0,0,-29],expr:'Proud',hands:['Soft','Point']});
const stop=key(point,{HandR:[0,0,-65],UpperArmR:[0,56,24],Head:[-8,5],hands:['Soft','Open'],expr:'Worried'});
const pinch=key(count,{HandR:[14,0,-4],hands:['Soft','Pinch'],Head:[2,-18,9],expr:'Suspicious'});
const shrug=key(both,{ForearmR:[0,35,-64],ForearmL:[0,-35,64],Chest:[-6],Head:[3,4,13],expr:'Worried'});
talk('Talk with a palm up','Offer an idea',2.5,[idle,palm,beat,palm,idle]);
talk('Compare two options','Weigh the other side',3.4,[idle,palm,beat,both,mirror(beat),mirror(palm),idle],4);
talk('Describe the size','This big',2.8,[idle,both,wide,wide,both,idle],2);
talk('Explain a detail','Tiny pinch',2.2,[idle,pinch,key(pinch,{HandR:[5,0,-20],Head:[6,-14]}),pinch,idle]);
talk('Make a point','One finger raised',2,[idle,count,key(count,{Spine:[11],Head:[6]}),count,idle]);
talk('Count off two points','Two fingers raised',2.8,[idle,count,beat,key(count,{hands:['Open','Peace'],Head:[-6,9]}),palm,idle],3);
talk('Point out a direction','Look over there',2.3,[idle,point,key(point,{Chest:[0,-13],Head:[4,-22]}),point,idle]);
talk('Interrupt politely','Hold that thought',1.8,[idle,stop,stop,palm,idle]);
talk('Ask a question','Questioning shrug',2.7,[idle,both,shrug,shrug,mirror(both),idle],2);
talk('Tell a story','Storyteller sweep',3.5,[idle,mirror(point),both,wide,beat,count,idle]);
talk('Agree while listening','Attentive listener',2.6,[idle,key(idle,{Head:[-4,12,9],Spine:[8],expr:'Curious'}),key(idle,{Head:[14,12],Spine:[9],expr:'Happy'}),key(idle,{Head:[-5,11]}),idle]);
talk('Welcome someone','Open invitation',2.5,[idle,key(wide,{Head:[-9,11],Chest:[-7],expr:'Happy'}),both,mirror(beat),idle]);

const sit=group('Seated','sit sitting seated chair rest floor desk');
const chair=key(idle,{ThighL:[-89,0,8],ThighR:[-89,0,-8],ShinL:[92],ShinR:[92],UpperArmL:[-34,0,-68],UpperArmR:[-34,0,68],ForearmL:[0,-50],ForearmR:[0,50]});
const bend=key(idle,{ThighL:[-49],ThighR:[-49],ShinL:[71],ShinR:[71],FootL:[-22],FootR:[-22],Spine:[26],UpperArmL:[-45,0,-68],UpperArmR:[-45,0,68]});
const lean=key(chair,{Spine:[25],Head:[-13,12],expr:'Curious'});
const floor=key(chair,{ShinL:[7],ShinR:[7],Spine:[-11],UpperArmL:[17,0,-71],UpperArmR:[17,0,71],ForearmL:[0],ForearmR:[0]});
const desk=key(chair,{Spine:[11],Head:[8],UpperArmL:[-19,0,-72],UpperArmR:[-19,0,72],ForearmL:[-14,-78],ForearmR:[-14,78],expr:'Focus'});
sit('Lower into a chair','Sit upright',1.6,[idle,bend,chair],2,false);
sit('Rise from a chair','Lean before standing',1.5,[chair,lean,bend,idle],1,false);
sit('Sit and stretch legs','Sit on the floor',2.6,[floor,key(floor,{ThighR:[-114,0,-15],ShinR:[54],Head:[15,-8]}),floor,mirror(floor),floor],0);
sit('Type at a desk','Seated typing',1.4,[desk,key(desk,{HandL:[-19],HandR:[10]}),desk,key(desk,{HandR:[-17],HandL:[9],Head:[11,-8]}),desk],0);
sit('Seated explanation','Seated palm up',2.5,[chair,key(chair,{UpperArmR:palm.UpperArmR,ForearmR:palm.ForearmR,HandR:palm.HandR,Head:[0,-13],expr:'Happy'}),lean,chair]);
sit('Sit and nod off','Slumped in chair',4.5,[chair,key(chair,{Head:[32],Spine:[17],expr:'Blink'}),key(chair,{Head:[22,9,16],expr:'Sleepy'}),chair]);
sit('Bounce a knee','Seated heel lift',.95,[chair,key(chair,{ThighR:[-104,0,-9],ShinR:[102],FootR:[28],Head:[3,-16]}),chair]);

const rest=group('Sleep','sleep sleeping nap lying down bed tired rest');
const back=key(idle,{Hips:[-90],Head:[6,12],expr:'Blink',UpperArmL:[0,0,-57],UpperArmR:[0,0,57]});
const side=key(idle,{Hips:[0,0,90],ThighL:[-49],ThighR:[-33],ShinL:[66],ShinR:[51],UpperArmL:[-59,0,-75],UpperArmR:[0,82,3],ForearmR:[0,9,-48],Head:[9,0,-8],expr:'Blink'});
const curl=key(side,{ThighL:[-86],ThighR:[-72],ShinL:[114],ShinR:[102],Spine:[16],Head:[17]});
const stretch=key(back,{UpperArmL:[0,0,61],UpperArmR:[0,0,-61],Head:[-7],expr:'Sleepy'});
const breath=p=>[p,key(p,{Chest:[-4],Spine:[-2],Head:[3,6]}),p];
rest('Sleep on back','Asleep face up',4.2,breath(back),0);
rest('Sleep on right side','Right side nap',3.7,breath(side),0);
rest('Sleep on left side','Left side nap',4.1,breath(mirror(side)),0);
rest('Curl up in sleep','Curled under blanket',4,[side,curl,curl,side]);
rest('Stretch after a nap','Morning stretch in bed',3.8,[back,stretch,stretch,key(back,{expr:'Happy'}),floor],1,false);
rest('Lie down from sitting','Reclining halfway',2.3,[floor,key(floor,{Hips:[-42],ThighL:[-47],ThighR:[-47],Head:[24],expr:'Sleepy'}),back],1,false);
rest('Sleep face down','Prone nap',4,breath(key(back,{Hips:[90],Head:[-8,68],UpperArmL:[0,0,27],ForearmL:[0,-18,71]})),0);

const react=group('Emotion acting','emotion acting reaction feeling');
const tense=key(idle,{Spine:[12],Head:[6],UpperArmL:[23,0,-57],UpperArmR:[23,0,57],ForearmL:[0,-32],ForearmR:[0,32],hands:['Fist','Fist'],expr:'Angry'});
const rant=key(point,{Spine:[18],Head:[-7,-17],hands:['Fist','Point'],expr:'Angry'});
const yell=key(count,{Chest:[-6],Head:[-13],hands:['Fist','Fist'],expr:'Angry'});
const chuckle=key(both,{Chest:[7],Head:[-12,0,7],expr:'Laugh'});
const laugh=key(idle,{Chest:[-14],Head:[-19],ForearmR:[0,56,-19],ForearmL:[0,-61,18],expr:'Laugh'});
const fold=key(laugh,{Spine:[29],Chest:[10],Head:[8],ForearmR:[0,92,-30],ForearmL:[0,-87,32]});
const giggle=key(count,{Head:[8,-9],ForearmR:[-10,48,-92],HandR:[-7,32],hands:['Soft','Soft'],expr:'Laugh'});
react('Angry glare','Angry clenched fists',2.4,[tense,key(tense,{Chest:[-6],Head:[11,8]}),tense],0);
react('Angry finger jab','Angry accusation',1.8,[tense,rant,tense,rant,tense]);
react('Angry fist shake','Fist in the air',1.7,[tense,yell,key(yell,{ForearmR:[0,41,-75]}),yell,tense]);
react('Angry stomp','Stomp windup',1.3,[tense,key(tense,{ThighR:[-63],ShinR:[75],UpperArmL:[-36,0,-46]}),key(tense,{Spine:[23],ThighR:[-22],ShinR:[16]}),tense]);
react('Laugh out loud','Laughing head back',2.1,[chuckle,laugh,chuckle,laugh,chuckle]);
react('Belly laugh','Laughing doubled over',2.8,[laugh,fold,chuckle,fold,laugh]);
react('Stifle a laugh','Quiet giggle',1.9,[idle,giggle,key(giggle,{Chest:[9],Head:[15,-9]}),giggle,idle]);
react('Seated laughter','Laughing in a chair',2.6,[chair,key(chair,{Head:[-19],Chest:[-10],expr:'Laugh'}),key(chair,{Spine:[21],Head:[4],expr:'Laugh'}),key(chair,{Head:[-12],expr:'Laugh'}),chair]);
react('Heavy sigh','Weary shoulders',3.2,[idle,key(idle,{Spine:[18],Head:[16],expr:'Sad'}),key(idle,{Chest:[-8],Head:[-6],expr:'Blink'}),idle]);
react('Look for a sound','Startled turn',2.1,[idle,key(stop,{Head:[-9,46],Chest:[0,22],expr:'Surprised'}),mirror(palm),idle]);

// Two strides with distinct contact, compression, passing and flight keys.
const run=group('Character runs','running run jog dash sprint stride athletic');
function gait(name,poseName,time,reach,knee,lean,air,arms,expr){
  const a=key(idle,{UpperArmL:[arms,0,-61],UpperArmR:[-arms,0,61],ForearmL:[0,-62],ForearmR:[0,72],Spine:[lean],Head:[-lean*.55],Chest:[0,11],ThighL:[-reach],ShinL:[knee],ThighR:[29],ShinR:[64],FootL:[reach-knee],FootR:[-9],lift:air,expr});
  const contact=key(a,{ThighL:[-32],ShinL:[33],ThighR:[15],ShinR:[72],lift:0});
  const pass=key(a,{ThighL:[-12],ShinL:[21],ThighR:[-19],ShinR:[98],FootL:[-9],UpperArmL:[0,0,-69],UpperArmR:[0,0,69],Chest:[3],lift:0});
  run(name,poseName,time,[a,contact,pass,mirror(a),mirror(contact),mirror(pass),a],0);
}
gait('Easy morning jog','Jogging stride',1.14,41,47,6,.025,22,'Happy');
gait('Run in a panic','Fleeing at speed',.76,73,55,23,.12,66,'Surprised');
gait('High knee run','High knee drive',1.04,90,90,4,.06,47,'Focus');
gait('Exhausted run','Running out of breath',1.45,35,51,29,.012,16,'Sleepy');
gait('Angry charge','Charging forward',.83,64,49,32,.07,53,'Angry');
gait('Bouncy cartoon run','Airborne running stride',1.24,77,34,10,.21,59,'Laugh');
