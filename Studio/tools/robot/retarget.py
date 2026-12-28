#!/usr/bin/env python3
"""Rebuild the CC0 RobotExpressive → Pico motion and still pose library.
Run from any directory: python tools/robot/retarget.py (requires numpy, scipy).
"""
import json
import struct
import hashlib
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation as Q, Slerp

WEB = Path(__file__).resolve().parents[2] / "app/src/main/assets/web"
if not WEB.exists():
    WEB = Path(__file__).resolve().parent
SOURCE_SHA256 = '047f5e5fb3bb6d378bd1df16ca6137f2a596c99b3a1b5690b4020c05aaf6f319'

def data(path):
    raw = path.read_bytes()
    if path.name == 'RobotExpressive.glb':
        assert hashlib.sha256(raw).hexdigest() == SOURCE_SHA256, 'Unexpected RobotExpressive asset'
    js_len = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20+js_len])
    def read(i):
        a = doc['accessors'][i]
        b = doc['bufferViews'][a['bufferView']]
        width = {'VEC4':4, 'VEC3':3, 'SCALAR':1}[a['type']]
        offset = 28+js_len+b.get('byteOffset',0)+a.get('byteOffset',0)
        assert a['componentType'] == 5126
        return np.ndarray((a['count'],width),buffer=raw,dtype='<f4',offset=offset,
                          strides=(b.get('byteStride',4*width),4)).astype('f8')
    return doc,read

doc,read = data((WEB/'models/RobotExpressive.glb') if (WEB/'models').exists() else WEB/'RobotExpressive.glb')
animations = {a['name']:a for a in doc['animations']}
def sample(name, n=None):
    a = animations.get(name, {'samplers':[], 'channels':[]})
    duration = max((read(s['input'])[-1,0] for s in a['samplers']),default=0)
    # Uniform sampling at up to 24 Hz (60-key editor limit).
    n = n or min(60,max(3, 1+round(24*duration)))
    ts = np.linspace(0,duration,n)
    keys = {}
    for c in a['channels']:
        target = c['target']
        i,prop = target['node'],target['path']
        if prop == 'weights':
            continue
        s = a['samplers'][c['sampler']]
        assert s.get('interpolation','LINEAR')=='LINEAR'
        times = read(s['input']).ravel()
        values = read(s['output'])
        t = ts.clip(times[0],times[-1])
        if len(times)==1:
            result = np.tile(values,(n,1))
        elif prop=='rotation':
            result = Slerp(times,Q.from_quat(values))(t).as_quat()
        else:
            result = np.column_stack([np.interp(t,times,col) for col in values.T])
        keys[i,prop] = result
    pos,rot,scale = {},{},{}
    def visit(i,parent=None):
        d = doc['nodes'][i]
        local = lambda name,default: keys.get((i,name),np.tile(d.get(name,default),(n,1)))
        p = local('translation',[0,0,0])
        r = Q.from_quat(local('rotation',[0,0,0,1]))
        s = local('scale',[1,1,1])
        assert np.max(np.ptp(s,axis=1)) < .0001
        if parent is not None:
            p = pos[parent]+rot[parent].apply(p*scale[parent])
            r = rot[parent]*r
            s = s*scale[parent]
        pos[i],rot[i],scale[i] = p,r,s
        for child in d.get('children',[]):
            visit(child,i)
    visit(0)
    return float(duration),pos,rot

# Source clip, Pico action, single-frame preset, 0-based frame selector, loop.
# Preserve the names of original tracks separately for provenance.
SELECTION = [
    ('Dance',    'Bot · Servo dance',    'Bot · Servo groove',  29, True),
    ('Jump',     'Bot · Spring jump',    'Bot · Airborne',       8, False),
    ('Wave',     'Bot · Gripper wave',   'Bot · Hello signal',  24, False),
    ('Punch',    'Bot · Piston punch',   'Bot · Full reach',     7, False),
    ('Running',  'Bot · Drive sprint',   'Bot · Fast lane',     13, True),
    ('ThumbsUp', 'Bot · Thumbs up',      'Bot · Approved',      22, False),
    ('Idle',     'Bot · Sensor sweep',   'Bot · Side scan',     48, True),
    ('WalkJump', 'Bot · Rolling hop',    'Bot · Mid-hop',        8, False),
    ('Yes',      'Bot · Confirm',        'Bot · Chin up',       15, False),
    ('No',       'Bot · Decline',        'Bot · Look away',     15, False),
]

def unit(v):
    return v / np.linalg.norm(v,axis=-1,keepdims=True)

def swing(a,b):
    """Shortest rotation mapping direction a to b; no additional roll."""
    a,b = np.broadcast_arrays(unit(np.array(a,dtype=float)),unit(np.array(b,dtype=float)))
    return Q.from_quat(unit(np.column_stack((np.cross(a,b),1+(a*b).sum(axis=1)))))

def angle(a,b):
    return np.arccos((unit(a)*unit(b)).sum(axis=1).clip(-1,1))

def oned(axis,a):
    return Q.from_euler(axis,a[:,None])

def cap(v,limit):
    """Bound a swing cone while retaining the source swing plane."""
    mag = np.linalg.norm(v,axis=-1,keepdims=True)
    return v*np.minimum(1,np.radians(limit) / np.maximum(mag,1e-9))

def split_aim(v,s,min_side):
    """Keep a minimum sideways component to clear the wide monitor."""
    v = unit(v)
    side = np.maximum(min_side,v[:,0]*s).clip(-1,1)
    v[:,1:] *= (np.sqrt(1-side**2)/np.maximum(np.linalg.norm(v[:,1:],axis=1),1e-8))[:,None]
    v[:,0] = side*s
    return unit(v)

def convert(name):
    duration,p,r = sample(name)
    n = len(p[6])
    # Calibrate resting head vs torso axes on the source robot, not Pico.
    _,neutral,ref = sample('Idle',3)
    rb = r[10]*ref[10][0].inv()
    rh = (r[10].inv()*r[12]) * (ref[10][0].inv()*ref[12][0]).inv()
    # Keep yaw (including the real head spin in Dance). Transfer excess
    # pitch/roll into the chassis to avoid driving the display through it.
    yaw,pitch,roll = rh.as_euler("YXZ").T
    tilt = np.column_stack([pitch,np.zeros(n),roll])
    local_tilt = cap(tilt,6)
    body = Q.from_rotvec(cap(rb.as_rotvec() + .58*(tilt-local_tilt),18))
    head = oned('Y',yaw)*Q.from_rotvec(local_tilt)
    # Gear the two physical receivers to the source head's gaze in chest
    # space. Project to a bounded linkage so the 360° spin stays continuous.
    gaze = rh.apply([0.,0.,1.])
    channels = {'Body':body, 'Head':head}
    for s,side in ((1,'L'),(-1,'R')):
        channels['Receiver'+side] = oned('X',gaze[:,0]-s*gaze[:,1])
    # Pico has only the lower cap of a sphere. Use source gait phase to rock
    # the cap in its housing rather than revealing a hole with a 360° spin.
    gait = (p[3][:,2]-p[67][:,2])-(neutral[3][0,2]-neutral[67][0,2])
    channels['Roller'] = oned('X',(.09*gait-.5*body.as_rotvec()[:,0]).clip(-.22,.22))
    for s,side,a in ((1,'L',17),(-1,'R',37)):
        # Source local arm axes are not in a T-pose. Use world joint centres
        # and express their directions in the source chest coordinate system.
        axis = np.array([s,0.,0.])
        direction = lambda i,j: unit(r[10].inv().apply(p[j]-p[i]))
        u = direction(a,a+2)
        v = direction(a+2,a+3)
        u = split_aim(u,s,.59+np.clip(u[:,1],0,.35)*.5)
        # Allow cross-body reaches only when safely in front of the chest.
        v = split_aim(v,s,.13-.38*np.clip((v[:,2]-.46)/.54,0,1))
        upper = swing(axis,u)
        fore = Q.from_rotvec(cap(swing(axis,upper.inv().apply(v)).as_rotvec(),101))
        channels['UpperArm'+side] = upper
        channels['Forearm'+side] = fore
        # Apply the measured palm swing relative to the source forearm.
        wrist = direction(a+3,a+4)
        palm = (upper*fore).inv().apply(wrist)
        bend = swing(axis,palm)
        channels['Hand'+side] = Q.from_rotvec(cap((bend*bend[0].inv()).as_rotvec(),19))
        if name not in ('Wave','ThumbsUp') or side != 'R':
            continue
        # Only these source clips animate individual fingers. Map the source
        # joint bends to Pico's two-fingered gripper. Its palm is much smaller.
        for key,j in [('Index',48),('Middle',41)]:
            for k in (1,2):
                i = j+k-1
                curl = angle(p[i]-p[i-1],p[i+1]-p[i])
                # Set the source's half-closed start pose to relaxed on Pico.
                amt = np.maximum(0,curl-curl[0]*.65) * .72
                channels[key+str(k)+side] = oned('Z',np.minimum(amt,np.radians(46 if k==1 else 36)))
        # Retarget the thumb toward its actual source direction as it opens.
        vthumb = direction(44,45)
        ref_thumb = unit([-.024,-.012,.027])
        palm = upper*fore*channels['HandR']
        target = palm.inv().apply(vthumb)
        extent = angle(p[45]-p[44],p[46]-p[45])
        openness = np.clip((extent[0]-extent)/np.radians(50),0,1)
        channels['Thumb1R'] = Q.from_rotvec(cap(swing(ref_thumb,target).as_rotvec(),94)*openness[:,None])
        channels['Thumb2R'] = oned('Z',-.25*openness)

    # Jump displacement is normalized to PoseMe dimensions; roller locomotion
    # remains on the ground. Saturate only tiny negative floor noise.
    lift = np.zeros(n)
    if name in ('Jump','WalkJump'):
        floor = np.minimum(p[3][:,1],p[67][:,1])
        lift = np.maximum(0,floor-floor[0]) * (1.75 / 4.5)
    keys = {key:rotation.as_quat().round(6).tolist() for key,rotation in channels.items()}
    frames = []
    for i in range(n):
        f = {key:qs[i] for key,qs in keys.items()}
        if lift[i] > .0001:
            f['lift'] = round(float(lift[i]),5)
        frames.append(f)
    return round(duration,6),frames

def pack():
    out = []
    for source,name,poseName,poseIndex,loop in SELECTION:
        duration,frames = convert(source)
        out.append(dict(name=name,category='Robot',source=source,poseName=poseName,
                        poseIndex=poseIndex,duration=duration,frames=frames,loop=loop))
    return out

if __name__ == '__main__':
    clips = pack()
    result = '// Generated by tools/robot/retarget.py from Quaternius RobotExpressive (CC0 1.0).\n'
    result += 'export const picoPack = [\n' + ',\n'.join(json.dumps(clip,ensure_ascii=False,allow_nan=False,separators=(',',':')) for clip in clips) + '\n];\n'
    (WEB/'pico-pack.js').write_text(result,encoding='utf-8')
    print(len(clips),'Pico clips,',sum(len(c['frames']) for c in clips),'frames,',len(result.encode()),'bytes')
