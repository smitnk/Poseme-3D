import {bank,eyes,mouths,accents,blank,valid} from './face-bank.js';
import {renderFace} from './face-thumb.js';
import {setLook,transition} from './face-surface.js';
const key='poseme.looks.1',sessions=new WeakMap();
const thumbCache=new Map();
export function faceEditor(c,{renderer,scene,request,push,add,original,toast}){
 const paint=(cv,v)=>renderFace(renderer,scene,c,v,cv);
 const state=sessions.get(c)||{page:'Presets',category:'All',q:''};
 sessions.set(c,state);
 const el=(tag,label='')=>Object.assign(document.createElement(tag),{textContent:label});
 const root=el('div');root.className='face-workshop';
 const button=(label,click,on=false)=>{const b=el('button',label);b.type='button';b.onclick=click;if(on)b.className='on';return b};
 const row=(...items)=>{const r=el('div');r.className='fw-row';r.append(...items);return r};
 function select(label,list,value,change){
  const s=el('select');s.ariaLabel=label;
  list.forEach((x,i)=>s.add(new Option(x,i)));s.selectedIndex=value;
  s.onchange=()=>change(s.selectedIndex);
  return s
 }
 function read(){
  try{return JSON.parse(localStorage.getItem(key)||'[]').filter(x=>typeof x?.name==='string'&&valid(x.v))}catch{return []}
 }
 function write(list){
  try{localStorage.setItem(key,JSON.stringify(list));return true}catch{toast('Storage full. Expression was not saved.');return false}
 }
 function preview(v,hot=false){
  const cv=el('canvas');cv.width=cv.height=hot?180:96;
  paint(cv,v);return cv;
 }
 function draw(){
  const v=c.look||blank(),live=preview(v,true);
  const tabs=['Presets','Mix','Saved'];if(original)tabs.push('Original');
  root.replaceChildren(row(...tabs.map(x=>button(x,()=>{state.page=x;draw()},state.page===x))));
  if(state.page==='Original'){
   root.append(button('Use original face',()=>{push();setLook(c);request()}));
   for(const node of original())root.append(node);
   return
  }
  const reset=button('Reset',()=>{push();setLook(c);request();draw()});
  const save=button('Save face',()=>{
   const field=el('input');field.maxLength=36;field.placeholder='Expression name';field.ariaLabel='Expression name';
   const form=row(field,button('Save',()=>{
    const name=field.value.trim();if(!name){field.focus();return}
    const list=read();list.unshift({name,v:c.look||blank()});
    if(write(list)){state.page='Saved';draw();toast('Expression saved')}
   }),button('Cancel',draw));
   save.disabled=true;root.insertBefore(form,root.children[2]);field.focus();
  });
  const top=row(live,save,reset,button('Add frame',add));top.classList.add('fw-top');root.append(top);
  function change(k,x){const value={...(c.look||v),[k]:x};if(value.sourcePreset==null){
   const prev=c.look||v;
   const id=bank.findIndex(p=>Object.keys(p.v).every(k=>k==='i'||prev[k]===p.v[k]));
   if(id>=0)value.sourcePreset=id
  }
  delete value.nativeBase;setLook(c,value);paint(live,value);request()}
  function slider(label,k,min,max){
   const node=el('label'),input=el('input'),out=el('output',String(v[k]));
   input.type='range';input.min=min;input.max=max;input.value=v[k];input.ariaLabel=label;
   input.onpointerdown=push;input.onkeydown=e=>{if(!e.repeat)push()};
   input.oninput=()=>{change(k,+input.value);out.value=input.value};
   node.append(el('span',label),input,out);root.append(node)
  }
  slider('Intensity','i',0,145);
  if(state.page==='Mix'){
   function pick(label,k,options){
    const menu=select(label,options,v[k],n=>{push();change(k,n)});
    root.append(row(el('strong',label),menu))
   }
   pick('Mouth','m',mouths);slider('Width','wide',45,145);slider('Opening','open',0,150);slider('Asymmetry','skew',-55,55);
   pick('Accents','a',accents);slider('Look across','x',-100,100);slider('Look up / down','y',-100,100);slider('Pupil size','p',25,155);
   for(const [k,side] of [['l','Left'],['r','Right']]){
    pick(side+' eye',k,eyes);slider(side+' eyelid',k+'o',0,140);slider(side+' pupil X',k+'x',-100,100);slider(side+' pupil Y',k+'y',-100,100);slider(side+' brow',k+'b',-95,95);slider(side+' brow tilt',k+'t',-100,100)
   }
   return
  }
  const saved=state.page==='Saved',items=saved?read():bank;
  const grid=el('div');grid.className='fw-grid';
  function cards(){
   grid.replaceChildren();
   items.forEach((item,i)=>{
    if(!saved&&((state.category!=='All'&&state.category!==item.category)||!item.name.toLowerCase().includes(state.q.toLowerCase())))return;
    const card=button('',()=>{push();const selection={...item.v};if(!saved&&c.look?.speech)Object.assign(selection,{speech:c.look.speech,amount:c.look.amount});
    transition(c,selection,request);paint(live,selection);
     root.querySelector('input[type=range]').value=item.v.i;root.querySelector('output').value=item.v.i;
     grid.querySelector('.on')?.classList.remove('on');card.classList.add('on')
    },!!c.look&&JSON.stringify(c.look)===JSON.stringify(item.v));
    card.ariaLabel=item.name;
    const img=el('img');img.alt='';img.loading='lazy';
    const id=c.type+JSON.stringify([c.hair,item.v]);
    if(thumbCache.has(id))img.src=thumbCache.get(id);
    else{
     const observer=new IntersectionObserver(rows=>{
      if(!rows.some(e=>e.isIntersecting))return;
      observer.disconnect();
      const draw=()=>{
       if(!img.isConnected)return;
       const src=preview(item.v).toDataURL();img.src=src;
       thumbCache.set(id,src);
       if(thumbCache.size>180)thumbCache.delete(thumbCache.keys().next().value);
      };
      if(window.requestIdleCallback)requestIdleCallback(draw,{timeout:700});else requestAnimationFrame(draw)
     });observer.observe(img)
    }
    card.append(img,el('span',item.name));
    if(saved){
     const box=el('div');box.append(card,button('Delete',e=>{
      const b=e.currentTarget;if(b.textContent==='Delete'){b.textContent='Confirm';return}
      const list=read();list.splice(i,1);if(write(list))draw()
     }));grid.append(box)
    }else grid.append(card)
   });
   if(!grid.children.length)grid.append(el('span',saved?'Save a face to use it on another character.':'No matching faces.'))
  }
  if(!saved){
   const categories=['All',...new Set(bank.map(x=>x.category))],search=el('input');
   search.type='search';search.placeholder='Search 139 faces';search.value=state.q;search.oninput=()=>{state.q=search.value;cards()};
   root.append(row(select('Expression group',categories,categories.indexOf(state.category),i=>{state.category=categories[i];cards()}),search))
  }
  root.append(grid);cards()
 }
 draw();return root
}
