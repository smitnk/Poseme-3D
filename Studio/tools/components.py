import json,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
D=json.load(open('coords.json'))
for name,d in D.items():
 if 'xyz' not in d:continue
 idx=np.array(d['tri']).reshape(-1,3);pos=np.array(d['xyz']);n,lab=connected_components(coo_matrix((np.ones(idx.size),(idx.flatten(),idx[:,[1,2,0]].flatten())),shape=(len(pos),)*2),directed=False)
 d['part']=lab.tolist()
 print(name,n,pos.min(0).round(2),pos.max(0).round(2))
 if name in ('mallow','aria','reed','bento'):
  for i in range(n):
   u=pos[lab==i];print(i,u[:,:2].mean(0).round(2),np.ptp(u,0)[:2].round(2))
json.dump(D,open('groups.json','w'))
