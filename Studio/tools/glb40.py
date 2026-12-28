import glob,struct,json,numpy as np,sys
def load(p):
 global g,b
 a=open(p,'rb').read()
 n=struct.unpack_from('<I',a,12)[0]
 g=json.loads(a[20:20+n]);b=bytearray(a[28+n:])
def arr(i):
 a=g['accessors'][i];v=g['bufferViews'][a['bufferView']]
 return np.frombuffer(b,{5126:'f',5121:'B',5123:'H',5125:'I'}[a['componentType']],offset=v.get('byteOffset',0)+a.get('byteOffset',0),count=a['count']*dict(VEC2=2,VEC3=3,VEC4=4,MAT4=16,SCALAR=1)[a['type']]).reshape(a['count'],-1)
def put(x,ty,box=False):
 global b
 x=np.ascontiguousarray(x)
 b=b+bytes(-len(b)%4)
 g['bufferViews'].append(dict(buffer=0,byteOffset=len(b),byteLength=x.nbytes))
 b=b+x.tobytes()
 a=dict(bufferView=len(g['bufferViews'])-1,count=len(x),type=ty,componentType={'f':5126,'I':5125,'H':5123,'B':5121}[x.dtype.char])
 if box:a.update(min=x.min(0).tolist(),max=x.max(0).tolist())
 g['accessors'].append(a);return len(g['accessors'])-1
def save(path):
 g['buffers'][0]['byteLength']=len(b)
 j=json.dumps(g,separators=(',',':')).encode();j+=b' '*(-len(j)%4);d=b+bytes(-len(b)%4)
 open(path,'wb').write(struct.pack('<5I',0x46546c67,2,28+len(j)+len(d),len(j),0x4e4f534a)+j+struct.pack('<2I',len(d),0x004e4942)+d)
