// Node 24 + ImageMagick fallback for headless builds without WebGL.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
export async function render(c,T,web){
 const mod=s=>import(new URL(s,web));
 const {poseRig,applyFrame,captureFrame}=await mod('studio.js');
 const {motionReactions}=await mod('motion-reactions.js');
 const {release24,release25,catalog}=await mod('catalog.js');
 const items=[...motionReactions,...release24,...release25];
 const makeRenderer=new Function('document','ImageData',fs.readFileSync(new URL('card-renderer.js',import.meta.url),'utf8')+';return makeRenderer')(
 {createElement:()=>({getContext(){return {putImageData:img=>this.data=Buffer.from(img.data.buffer)}}})},
 class{constructor(w,h){this.data=new Uint8ClampedArray(w*h*4)}});
 const write=(w,h,data,name)=>execFileSync('convert',['-size',w+'x'+h,'-depth','8','rgba:-','-resize','50%','-quality','90',fileURLToPath(new URL('thumbs/'+c.type+name,web))],{input:data});
 const sync=()=>{c.group.updateMatrixWorld(true);c.group.traverse(o=>o.isSkinnedMesh&&o.skeleton.update())};
 const active=catalog(c),base=captureFrame(c);
 sync();write(320,400,makeRenderer(T,c,160,200)().data,'.png');
 const cols=10,rows=Math.ceil(items.length/cols),atlas=Buffer.alloc(cols*rows*192*224*4),draw=makeRenderer(T,c,96,112),poses={},actions={};
 for(const [i,item] of items.entries()){
  applyFrame(c,base);poseRig(c,active.poses[item.poseName]);sync();
  const data=draw().data;
  for(let y=0;y<224;y++)data.copy(atlas,((Math.floor(i/cols)*224+y)*cols+i%cols)*768,y*768,(y+1)*768);
  poses[item.poseName]=actions[item.name]=i;
 }
 write(cols*192,rows*224,atlas,'-cards.webp');
 const path=new URL('cards.js',web),[head,json]=fs.readFileSync(path,'utf8').split('export const cards=');
 const meta=JSON.parse(json.trim().replace(/;$/,''));
 meta[c.type]={poses,actions,cols,rows};
 fs.writeFileSync(path,head+'export const cards='+JSON.stringify(meta)+';\n');
 applyFrame(c,base);
}
