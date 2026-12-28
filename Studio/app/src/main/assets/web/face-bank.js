// Four sheets in reading order. Eye codes are screen left then right.
// The actor's own left eye is screen right in the front view.
export const eyes=['Round','Wide','Drowsy','Closed','Glare','Worried','Pinpoint','Star','Squeeze','Gloss','Flat','Spiral','Dot','Heart','Sleep','Tear','Side','Black','Blank'];
export const mouths=['Calm','Smile','Grin','Laugh','Gasp','Frown','Tremble','Clench','Shout','Smirk','Pout','Whistle','Fangs','Tongue','Grit','Giggle','Tiny','Yawn','Wail','Drool','Pucker','Snarl','Shock','Teeth','Crooked','Flat','Open','Sneer','Quiver','Cat','Hush','Scream'];
export const accents=['None','Blush','Sweat','Tears','Flush','Gloom','Shiver','Sparkle','Blush + sweat','Panic','Shadow','Sleep','Drool','Splash','Shade'];
export const bank=[];
export const blank=()=>({l:0,r:0,m:0,x:0,y:0,lx:0,rx:0,ly:0,ry:0,lo:100,ro:100,lb:0,rb:0,lt:0,rt:0,p:100,i:100,a:0,skew:0,wide:100,open:100});
function group(category,rows){
 for(const [name,r,m,x=0,y=0,tilt=0,a=0,l=r,skew=0,p=100,brow=0] of rows){
  bank.push({category,name,v:{...blank(),l,r,m,x,y,rt:tilt,lt:tilt,a,skew,p,lb:brow,rb:brow}});
 }
}
group('Joy',[
 ['Side smile',0,1,85,0,0,1,0,-15],['Beaming',0,3,36,22,-10,0,16,-18],['Starstruck',7,3,0,0,-28,7],['Overjoyed',2,2,0,-24,-35,1,2,-20,130],
]);
group('Sadness',[
 ['Let down',5,5,-65,40,-40,1,5,20],['Holding tears',15,6,-75,10,-55],['Grief',1,6,-30,-30,-65,0,5,0,72],['Sobbing',15,14,-70,-30,-75,3,15,-15,50]
]);
group('Anger',[
 ['Irritated',2,10,65,0,45],['Fuming',4,21,40,0,72,0,16,24],['Livid',4,7,0,0,85,6,4,-20,55],['Boiling over',6,5,0,0,100,6,4,12,62]
]);
group('Fatigue',[
 ['Running low',2,9,30,45,-24,7],['Fading',2,14,22,20,-52,14,2,12],['Spent',10,0,-48,0,15,14],['All nighter',2,10,0,30,-32,11,14,17]
]);
group('Flustered',[
 ['Awkward',0,23,-79,0,-45,2,16,-12],['Overthinking',16,3,82,0,-55,8,16,-15],['Mortified',16,2,-95,0,-36,8,18,-15],['Blushing panic',18,14,60,30,-67,8,6,23]
]);
group('Fear',[
 ['Startled',6,14,0,-4,-22,0,1,-9,52,45],['Breaking out',6,21,10,15,-35,2,6,17],['Spooked',1,8,-70,25,-42,9,6,-22,42],['Petrified',6,31,0,20,-58,13,6,-8,65,70]
]);
group('Reactions A',[
 ['A1 · Caught out',16,23,86,0,0,2,16,-6],['B1 · Goofy',8,3,-65,7,-18,0,1,25],['C1 · Delight',16,26,-10,66,-22,0,16,2],['D1 · Big wink',3,2,85,0,0,0,16],['E1 · Scheme',4,9,64,18,48,0,10,-9],
 ['A2 · Unmoved',10,16,50,0,31,2],['B2 · Innocent',16,11,85,-10,-54],['C2 · Wince',8,14,60,0,47,0,10,-18],['D2 · Peek down',1,16,15,85,0,0,1,0,140],['E2 · Hollow grin',18,27,0,0,28,5,8,-39],
 ['A3 · Joyful tears',9,3,0,-53,-45,4],['B3 · Bashful',14,29,0,0,-22,8],['C3 · Dread',6,21,72,0,-10,5,10,-26],['D3 · Menace',10,9,70,0,50,5,2,-20],['E3 · Pitiful',5,4,0,48,-39,0,5,12,54],
 ['A4 · Uneasy',6,0,0,48,-6,5,6,18],['B4 · Yelling',4,8,56,23,74,0,8,-36],['C4 · Sheepish',8,9,80,0,20,1,10,13],['D4 · Disbelief',16,11,-45,-48,32,0,10,20],['E4 · Frozen',1,16,0,-5,-55,10,1,0,29]
]);
group('Reactions B',[
 ['A5 · Determined',4,16,52,0,88,0,4,-10,43],['B5 · Snicker',3,23,0,0,10,0,3,-12],['C5 · Offended',4,7,0,8,73,0,4,17,35],['D5 · Admire',1,16,0,-86,-22,4],['E5 · Tearful',15,28,-70,10,-40,4,15,-10],
 ['A6 · Hungry',16,17,50,-45,-30,12],['B6 · Done',10,25,0,0,0,0,10,0,12],['C6 · Judging',10,16,68,0,22,0,2],['D6 · Tender',9,4,-50,23,-45,1,5,0,120],['E6 · Chuckle',3,1,0,0,19,1,3,-31],
 ['A7 · Guilty',2,9,0,45,0,14,10,23],['B7 · Yum',16,13,70,-35,0,0,0,7],['C7 · Cackle',6,3,-33,0,0,2,1,-12,50],['D7 · Cheeky',17,2,0,0,60,7],['E7 · Pleading',2,5,0,-45,-54,14,5],
 ['A8 · Puppy eyes',9,16,0,-30,-45,1,9,0,149],['B8 · Puzzled',18,0,0,0,33,6,18,-20],['C8 · Elated',3,3,0,0,-31,7],['D8 · Speechless',18,16,0,0,0,3,12],['E8 · Dazed',6,19,0,0,-12,12,11,-16]
]);
group('Energy',[
 ['Energy · Low',0,16,10,0,-19,0,1,0,64],['Energy · Mid',0,1,0,0,-15],['Energy · High',1,1,0,0,63,7,1,0,55],
 ['Anger · Low',2,25,5,0,32],['Anger · Mid',4,27,0,0,55],['Anger · High',4,7,0,25,93,0,4,0,83],
 ['Confidence · Low',5,9,30,6,-45,2,2,15],['Confidence · Mid',2,9,0,0,-22,0,2,-16],['Confidence · High',2,29,0,0,-30,1],
 ['Instability · Low',6,25,60,0,0,0,6,0,58],['Instability · Mid',6,1,0,0,0,0,1,0,43],['Instability · High',6,12,-36,10,-10,6,6,0,53],
 ['Evil · Low',2,16,0,0,41],['Evil · Mid',4,12,30,4,54,0,2,-24],['Evil · High',4,12,0,14,96,10,4,0,45],
 ['Shy · Low',0,16,12,26,-43,1,0,0,61],['Shy · Mid',1,1,15,10,-60,4,0,8,77],['Shy · High',9,6,0,0,-78,4,9,0,155],
 ['Hmph · Low',0,25,0,0,37],['Hmph · Mid',10,10,0,0,34],['Hmph · High',8,28,0,0,62,4],
 ['Fuwa · Low',14,4,0,0,-17,1],['Fuwa · Mid',0,4,0,0,-16,1,0,0,92,40],['Fuwa · High',9,26,0,-26,-24,4,9,0,145]
]);
group('Acting',[
 ['Serene',0,1,20,-53,0,0,0,3,87],['Complacent',0,25,0,-42,0],['Anxious',0,28,69,-13,-38],['Distracted',0,20,-65,-73,0],['Pensive',0,10,-77,7,-10,0,0,15],['Bored',2,5,15,0,0],
 ['Happy',0,13,0,-34,-24],['Trusting',0,1,55,0,-16,0,0,-19],['Afraid',1,6,0,3,-63,0,1,0,57],['Surprised',0,11,0,0,-13,0,0,0,57],['Sad',5,5,15,65,-55],['Disgusted',5,27,55,0,31,0,2,14],
 ['Ecstatic',0,3,0,-51,-37,7,0,0,115],['Admiring',2,1,0,-72,-20],['Terrified',1,18,15,12,-72,2,1,0,32],['Amazed',1,22,0,0,0,0,1,0,69],['Depressed',5,0,30,30,-31,14],['Loathing',4,27,80,0,68,0,2,-17],
 ['Annoyed',2,0,0,0,23],['Exhausted',2,14,75,0,-27,11,2,-14],['Confused',4,16,22,0,38,0,0,22],['Paranoid',16,20,-82,0,68,0,0,13],['Smug',2,9,60,0,5,0,2,-12],['Nervous',0,15,-42,37,-45,2,0,-28],
 ['Angry',4,21,0,0,69,0,4,9],['Sleepy',14,17,0,0,-26,12,14,-29],['Clueless',0,4,36,44,-19,0,6,18,55],['Hysterical',6,7,35,0,-46,2,1,-27,46],['Confident',16,1,0,0,30,0,16,0,67],['Ashamed',8,10,0,0,48,1],
 ['Furious',4,7,0,0,88,6,4,-17,61],['Embarrassed',5,0,73,0,-48,4,0,0,84],['Overwhelmed',1,18,0,32,-53,3,1,-19,50],['Hopeful',9,13,0,-40,-59,7],['Lonely',5,6,0,0,-54,0,5,0,71],['Lovestruck',13,9,53,27,-19,1,13,-15],
 ['Jealous',16,28,-80,0,39,0,10,-12],['Mischievous',2,2,49,0,65,0,10,-18],['Teary-eyed',15,5,0,-75,-74,3,15,-11],['Hehe',12,2,0,0,0],['Zoink',12,25,0,0,0,0,12,-8,73],['Kawaii',8,29,0,0,-15,1]
]);
group('Essentials',[['Neutral',0,0],['Wink',0,1,24,0,-18,0,3],['Laugh',3,3],['Thinking',0,24,42,-63,-12,0,16],['Shock',1,22,0,0,-51,0,1,0,31],['Blink',14,0]]);
export const valid=v=>v&&(!v.nativeBase||(Array.isArray(v.nativeBase)&&v.nativeBase.length===39&&v.nativeBase.every(n=>Number.isFinite(n)&&n>=0&&n<=1)))&&
 (v.speech==null||['A','E','I','O','U','L','FV','BMP','QW','R','TH','CH','CD','AW','H'].includes(v.speech))&&(v.amount==null||(Number.isFinite(v.amount)&&v.amount>=0&&v.amount<=100))&&Object.keys(blank()).every(k=>Number.isFinite(v[k])&&Math.abs(v[k])<=200)&&[v.l,v.r,v.a,v.m].every(Number.isInteger)&&!!eyes[v.l]&&!!eyes[v.r]&&!!mouths[v.m]&&!!accents[v.a];

group('Essentials',[['Crooked grin',4,2,55,-15,34,1,0,45,93],['Side whistle',16,11,-90,-25,15,0,2,28,82],['Uneasy gasp',6,26,-48,35,-56,2,1,-21,78]]);
