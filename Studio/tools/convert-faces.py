"""Rebuild the offline cartoon preset bank with Python 3.10+, no network.
See the bundled face-credits.txt for data provenance and licenses.
"""
import json
from pathlib import Path
from collections import defaultdict

HERE=Path(__file__).resolve().parent
data=json.loads((HERE/'face-source.json').read_text())
bank={}
def cap(x,lo,hi):
    return round(min(hi,max(lo,x)),3)

def add(name,category,source,m,tags=''):
    """Map source action units to the available cartoon silhouette controls.
    Positive slant raises the outer corner. Eyes take some brow/cheek
    motion because Mallow has no independent brows. A closed lip is not
    equivalent to a negative jaw rotation on the source skeleton.
    """
    m=defaultdict(float,m)
    jaw=cap(13*m['jaw']+6*m['part']-3*m['close']+2*m['upper']+2*m['pucker']+2*m['stretch']-2*m['press']-2*m['chin']+1.5*m['smile']-2*m['frown'],-5,14)
    asym=cap(15*m['asym'], -16,16)
    gaze=cap(12*m['gaze'],-11,11)
    pitch=cap(10*m['pitch'],-9,9)
    smile=cap(m['smile']-m['frown'], -1,1)
    lids=[];lean=[];arch=[]
    for k in ('L','R'):
        down,inner,outer,squint,cheek,wide,blink=[m[field]+m[field+k] for field in
            ('down','inner','outer','squint','cheek','wide','blink')]
        lids.append(cap(1-.93*blink+.36*wide-.35*squint-.18*cheek-.25*down+.12*outer+.08*inner-.15*m['nose']-.09*m['pitch']-.085*m['smile']-.12*m['pucker']-.10*m['press']-.12*m['chin']-.06*m['stretch'],.07,1.38))
        lean.append(cap(22*down-19*inner+11*outer+14*smile+5*cheek+7*m['nose']+6*m['upper']+3*m['part']+4*m['jaw']-5*m['chin']+3*m['stretch'],-29,29))
        arch.append(cap(32*down-28*inner+20*outer+11*smile+9*m['nose']+9*m['upper']-6*m['chin'],-34,34))
    assert name not in bank
    bank[name]=dict(category=category,source=source,tags=tags,lids=lids,slant=lean,brows=arch,
                    jaw=jaw,smile=smile,tilt=asym,gaze=gaze,pitch=pitch)

def makehuman(v):
    x=defaultdict(float,v)
    avg=lambda unit: (x['Left'+unit]+x['Right'+unit])*.5
    m=dict(jaw=max(x['JawDrop'],x['JawDropStretched']),part=x['lowerLipDown'],
           upper=x['UpperLipUp'],nose=x['NoseWrinkler'],chin=x['lowerLipUp'],pucker=x['LipsKiss'],
           press=x['CheeksPump'],stretch=x['UpperLipStretched'],close=x['CheeksSuck'],
           gaze=avg('EyeturnLeft')-avg('EyeturnRight'),pitch=avg('EyeDown')-avg('EyeUp'))
    for side in ['Left','Right']:
        for unit,key in [('BrowDown','down'),('OuterBrowUp','outer'),('InnerBrowUp','inner'),('UpperLidOpen','wide'),
                         ('UpperLidClosed','blink'),('LowerLidUp','squint'),('CheekUp','cheek')]:
            m[key+side[0]]=x[side+unit]
    curve=lambda s: x['Mouth'+s+'PullUp']-x['Mouth'+s+'PullDown']-.47*x['Mouth'+s+'Platysma']
    m['smile']=.5*(curve('Left')+curve('Right'))+.28*avg('CheekUp')
    m['asym']=curve('Left')-curve('Right')+x['MouthMoveLeft']-.42*x['ChinRight']+.38*(x['MouthLeftPullSide']-x['MouthRightPullSide'])
    return m

def talking(v):
    x=defaultdict(float,v)
    avg=lambda key:(x[key+'Left']+x[key+'Right'])/2
    m=dict(inner=x['browInnerUp'],blink=x['eyesClosed'],gaze=x['eyesRotateY'],
           pitch=x['eyesRotateX']+x['eyesLookDown']-x['eyesLookUp'],
           jaw=x['jawOpen'],part=x['mouthOpen']+avg('mouthLowerDown'),
           smile=x['mouthSmile']+avg('mouthSmile'),frown=avg('mouthFrown'),
           upper=avg('mouthUpperUp'),pucker=x['mouthPucker']+.5*x['mouthFunnel'],
           nose=avg('noseSneer'),stretch=avg('mouthStretch'),press=avg('mouthPress'),
           asym=x['mouthLeft']-x['mouthRight']+x['mouthSmileLeft']-x['mouthSmileRight'],
           chin=x['mouthShrugLower'],close=x['mouthClose'])
    for s in ['Left','Right']:
        for unit,key in [('browDown','down'),('browOuterUp','outer'),('eyeWide','wide'),('eyeBlink','blink'),
                         ('eyeSquint','squint'),('cheekSquint','cheek')]:
            m[key+s[0]]=x[unit+s]
    return m

names={
 'anger':'Snarl', 'attention':'Attentive', 'boring':'Bored','cry':'Tearful',
 'determination':['Determined','Grit'], 'disgust':'Disgusted','doubt':'Doubtful',
 'effort':['Strain','Heavy effort','Wince'], 'fear':['Uneasy','Terrified','Alarmed','Panic'],
 'laugh':['Chuckle','Belly laugh'], 'sad':['Pout','Downcast'], 'sceptical':'Skeptical',
 'sleep':'Asleep','smile':['Crooked smile','Cheeky smile','Polite smile','Broad smile','Toothy smile'],
 'stunned':'Stunned','surprise':['Amazed','Delighted'],'threaten':['Warning','Glare'],'vocalize':'Calling out'}
for key,v in data['MakeHuman'].items():
    style=key[:-2]
    name=names[style]
    label=name if isinstance(name,str) else name[int(key[-2:])-1]
    add(label,'Emotions','MakeHuman/'+key,makehuman(v),style+' '+('pain hurt injury' if style=='effort' else ''))

for key,row in data['TalkingHead'].items():
    # These four have identical facial tracks to earlier items, and Dozing
    # contributes only a blink, which is already a Studio preset.
    if key in {'Happy tears','Adoring','Enchanted','Furious','Dozing'}: continue
    channels=row['channels']
    best=max(range(max(map(len,channels.values()))),key=lambda i:sum(abs(a[min(i,len(a)-1)]) for a in channels.values()))
    weights={k:a[min(best,len(a)-1)] for k,a in channels.items()}
    add('Rage' if key=='Pouting' else key, 'Emoji', 'TalkingHead/'+row['emoji'],talking(weights),row['emoji'])
for key,label in zip(['neutral','happy','angry','sad','fear','disgust','love'],
                     ['Resting gaze','Content','Irritated','Melancholy','Nervous','Distaste','Affection']):
    add(label,'Moods','TalkingHead/mood/'+key,talking(data['TalkingHeadMoods'][key]),key)

# Reported prototypical active units, mapped onto an intentionally small
# cartoon rig. Values here describe the retarget, not measured intensities.
units={1:'inner',2:'outer',4:'down',5:'wide',6:'cheek',7:'squint',9:'nose',10:'upper',
       12:'smile',15:'frown',17:'chin',20:'stretch',24:'press',25:'part',26:'jaw'}
for label,active in data['Ko2018'].items():
    add(label,'AU blends','Ko 2018 / Table 1: '+','.join(map(str,active)),{units[k]:.85 for k in active},'compound')
for stem,label in [('BrowDown','Lower brow'),('InnerBrowUp','Lift inner brow'),('OuterBrowUp','Lift outer brow'),
                   ('UpperLidOpen','Wide eye'),('LowerLidUp','Squint'),('CheekUp','Cheek lift')]:
    for side in ['Left','Right']:
        key=side+stem
        assert key in data['MakeHumanUnits']['framemapping']
        add(label+' '+side[0],'Eye details','MakeHuman/unit/'+key,makehuman({key:1}),side)
assert len(bank)==100
out=HERE.parent/'app/src/main/assets/web/face-pack.js'
out.write_text('// Generated by tools/convert-faces.py. Source and license details: face-credits.txt.\nexport const facePack = {\n'+
               ',\n'.join('  '+json.dumps(k)+':'+json.dumps(v,ensure_ascii=False,separators=(',',':')) for k,v in bank.items())+'\n};\n')
print('Wrote',len(bank),'face presets.')
for rig in ['mallow','pico','mochi']:
    states={}
    for label,f in bank.items():
        fields=['lids','slant','tilt']+(['brows','smile'] if rig=='pico' else ['jaw','gaze','pitch'])
        sig=str([f[k] for k in fields])
        if sig in states: print(rig,'Duplicate:',label,states[sig])
        states[sig]=label
