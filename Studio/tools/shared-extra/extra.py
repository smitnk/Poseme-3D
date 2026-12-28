#!/usr/bin/env python3
"""Offline conversion for PoseMe's Quaternius and Ian Mason motion excerpts."""
import argparse, hashlib, json, struct
from pathlib import Path
from functools import lru_cache
import numpy as np
from scipy.spatial.transform import Rotation as R, Slerp

HERE=Path(__file__).resolve().parent
LINKS = [
    ('Hips','pelvis','Hips',None),
    ('Spine','spine_01','Chest','Hips'),
    ('Chest','spine_03','Chest4','Spine'),
    ('Head','Head','Head','Chest'),
]
for side,prefix in (('L','Left'),('R','Right')):
    for key,bone,joint,parent in (
        ('UpperArm','upperarm','Shoulder','Chest'),
        ('Forearm','lowerarm','Elbow','UpperArm'+side),
        ('Hand','hand','Wrist','Forearm'+side),
        ('Thigh','thigh','Hip','Hips'),
        ('Shin','calf','Knee','Thigh'+side),
        ('Foot','foot','Ankle','Shin'+side),
        ('Toes','ball','Toe','Foot'+side)):
        LINKS.append((key+side,bone+'_'+side.lower(),prefix+joint,parent))

def rotation_delta(world):
    # Collapse shoulders, extra spine segments, and neck into the core
    # character channels without losing the measured global orientations.
    out={}
    for key,_,_,parent in LINKS:
        delta = (world[parent].inv()*world[key]) if parent else world[key]
        q=delta.as_quat()
        if q[0,3]<0: q[0]*=-1
        for i in range(1,len(q)):
            if q[i-1] @ q[i]<0: q[i]*=-1
        q=np.round(q,5)
        q[q==0]=0
        out[key]=q.tolist()
    return [{k:qs[i] for k,qs in out.items()} for i in range(len(out['Head']))]

def raw_glb(name):
    raw=Path(name).read_bytes()
    size=struct.unpack_from('<I',raw,12)[0]
    meta=json.loads(raw[20:20+size])
    def read(index):
        acc=meta['accessors'][index]
        view=meta['bufferViews'][acc['bufferView']]
        width={'VEC4':4,'VEC3':3,'SCALAR':1}[acc['type']]
        offset=28+size+view.get('byteOffset',0)+acc.get('byteOffset',0)
        assert acc['componentType']==5126
        return np.ndarray((acc['count'],width),buffer=raw,dtype='<f4',offset=offset,
                          strides=(view.get('byteStride',4*width),4)).astype('f8')
    return meta,read

@lru_cache(None)
def ual_asset(path):
    meta,read=raw_glb(path)
    nodes=meta['nodes']
    animations={a['name']:a for a in meta['animations']}
    index={v['name']:i for i,v in enumerate(nodes)}
    parents={child:i for i,v in enumerate(nodes) for child in v.get('children',[])}
    def sample(name=None):
        tracks={}
        duration=0
        if name is not None:
            a=animations[name]
            for c in a['channels']:
                i=c['target']['node']
                prop=c['target']['path']
                if prop=='scale': continue
                s=a['samplers'][c['sampler']]
                assert s.get('interpolation','LINEAR')=='LINEAR'
                ts=read(s['input']).ravel()
                tracks[i,prop]=(ts,read(s['output']))
                duration=max(duration,float(ts[-1]))
        n=1 if name is None else min(60,max(3,1+round(duration*30)))
        ts=np.linspace(0,duration,n)
        @lru_cache(None)
        def forward(i):
            d=nodes[i]
            p=np.tile(d.get('translation',[0,0,0]),(n,1))
            q=R.from_quat(np.tile(d.get('rotation',[0,0,0,1]),(n,1)))
            if (i,'translation') in tracks:
                t,v=tracks[i,'translation']
                p=np.column_stack([np.interp(ts,t,col) for col in v.T])
            if (i,'rotation') in tracks:
                t,v=tracks[i,'rotation']
                q=Slerp(t,R.from_quat(v))(np.clip(ts,t[0],t[-1])) if len(t)>1 else R.from_quat(np.tile(v[0],(n,1)))
            if i not in parents: return p,q
            pp,pq=forward(parents[i])
            return pp+pq.apply(p),pq*q
        world={name:forward(index[name]) for _,name,_,_ in LINKS}
        forward.cache_clear()
        return duration,world
    rest=sample()[1]
    axes={}
    for side,sign in (('_l',1),('_r',-1)):
        for bone,child,x in [('upperarm','lowerarm',[sign,0,0]),('lowerarm','hand',[sign,0,0]),
                            ('thigh','calf',[0,-1,0]),('calf','foot',[0,-1,0])]:
            v=rest[child+side][0][0]-rest[bone+side][0][0]
            axes[bone+side]=R.align_vectors(v/np.linalg.norm(v),x)[0]
    return sample,rest,axes

def convert_ual(path,name):
    sample,rest,axes=ual_asset(path)
    duration,actual=sample(name)
    world={}
    for key,bone,_,_ in LINKS:
        world[key]=actual[bone][1]*rest[bone][1][0].inv()*axes.get(bone,R.identity())
    frames=rotation_delta(world)
    return duration,frames,world

def bvh_data(path):
    with open(path,encoding='ascii') as f:
        joint_order=[]
        parents={}
        stack=[]
        while True:
            line=next(f).strip()
            if line=='MOTION': break
            if line.startswith(('JOINT ','ROOT ')):
                name=line.split()[1]
                joint_order.append(name)
                if stack: parents[name]=stack[-1]
            if line.startswith('End Site'): name='_end'
            if line=='{': stack.append(name)
            if line=='}': stack.pop()
            if line.startswith('CHANNELS'): assert line.endswith('Yrotation Xrotation Zrotation')
        n=int(next(f).split()[-1])
        dt=float(next(f).split()[-1])
        matrix=np.fromstring(f.read(),sep=' ').reshape(n,-1)
        assert abs(60*dt-1)<.0001 and 3+3*len(joint_order)==matrix.shape[1]
    return matrix,joint_order,parents

def convert_bvh(path,start,stop):
    m,order,parents=bvh_data(path)
    frames=m[start:stop+1]
    # Trim a single straight segment; rotate the entire performance to face
    # +Z and remove horizontal travel. The source bind axes are already a T.
    yaw=np.radians(frames[:,3])
    mid=np.arctan2(np.sin(yaw).mean(),np.cos(yaw).mean())
    n=min(60,max(3,1+round((stop-start)/2)))
    ts=np.linspace(0,len(frames)-1,n)
    qs={}
    for i,name in enumerate(order):
        local=R.from_euler('YXZ',frames[:,3+i*3:6+i*3],degrees=True)
        q=Slerp(np.arange(len(frames)),local)(ts)
        qs[name]=qs[parents[name]]*q if name in parents else R.from_euler('Y',-mid)*q
    world={key:qs[bone] for key,_,bone,_ in LINKS}
    return (stop-start)/60,rotation_delta(world),world

def build(raw):
    import csv
    for filename,ref in json.loads((HERE/'assets.json').read_text()).items():
        if hashlib.sha256((raw/filename).read_bytes()).hexdigest() != ref['sha256']:
            raise ValueError('Unexpected source digest: '+filename)
    clips=[]
    with (HERE/'selection.csv').open(encoding='utf-8') as csvfile:
        for row in csv.DictReader(csvfile):
            family,name=row['source'].split('/')
            if family=='100STYLE':
                duration,frames,_=convert_bvh(raw/(name+'.bvh'),int(row['start']),int(row['stop']))
            else:
                duration,frames,_=convert_ual(raw/(family+'.glb'),name)
            clip={k:row[k] for k in ('name','category','source','poseName')}
            clip.update(poseIndex=int(row['poseIndex']),duration=round(duration,6),loop=name.endswith('_Loop'),frames=frames)
            if name.startswith('Hit_'):
                clip['tags']='hurt pain injury impact reaction'
            elif name.startswith(('Limp','DragLeftLeg')):
                clip['tags']='limping hurt injury leg pain gait'
            elif name=='Bandage_Loop':
                clip['tags']='first aid treatment injury care'
            elif name in ('Crying','Depressed_FW'):
                clip['tags']='sad sadness tears crying upset'
            elif name in ('Counter_Angry','Angry_FW'):
                clip['tags']='anger frustrated frustration mad'
            elif name in ('Celebration','Elated_ID','Elated_FW'):
                clip['tags']='happy happiness joy cheer'
            elif row['category']=='Stage combat':
                clip['tags']='fight fighting martial arts'
            clips.append(clip)
    assert len(clips)==40
    for key in ('source','name','poseName'):
        assert len({c[key] for c in clips})==len(clips)
    poses=[]
    for clip in clips:
        frames=clip['frames']
        assert 3<=len(frames)<=60 and 0<=clip['poseIndex']<len(frames)
        assert len(clip['name'])<=40 and len(clip['poseName'])<=40
        q=np.array([[frame[k] for k,*_ in LINKS] for frame in frames])
        assert np.max(abs(np.linalg.norm(q,axis=2)-1))<.0001
        assert np.max(abs(q[0]-q[1:]))>.01, clip['name']
        poses.append(q[clip['poseIndex']])
    poses=np.array(poses)
    for i in range(len(poses)-1):
        proximity=np.abs((poses[i+1:]*poses[i]).sum(axis=2)).mean(axis=1)
        assert max(proximity)<.99999
    return clips

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('raw',type=Path,help='Folder containing the source files in assets.json')
    parser.add_argument('--out',type=Path,default=HERE.parents[1]/'app/src/main/assets/web/motion-extras.js')
    args=parser.parse_args()
    clips=build(args.raw)
    data='// Quaternius UAL 1 & 2 (CC0) + The 100STYLE Dataset - Ian Mason (CC BY 4.0). See motion-credits.txt.\n'
    data+='export const motionExtras = [\n'+',\n'.join(json.dumps(clip,allow_nan=False,separators=(',',':')) for clip in clips)+'\n];\n'
    args.out.write_text(data,encoding='utf-8')
    print(len(clips),'actions,',sum(len(c['frames']) for c in clips),'frames,',len(data),'bytes')
