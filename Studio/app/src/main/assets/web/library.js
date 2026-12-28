import {moods} from "./actor-faces.js";
import { catalog, newMotion, shared, release24, release25 } from './catalog.js';
import { cards } from './cards.js';
import { region, cast } from './studio.js';

// Preserve filters when applying a pose, undoing, or returning from playback.
const filters = new Map();
// The filters belong to the library, but the applied card belongs to one
// character. Compare face and body separately so they can be edited together.
function channels(c,kind){
  if(kind==='actions')return null; // last preview, not an applied pose
  const face=kind==='expressions', values=face ? [...(c.faceMesh?.morphTargetInfluences??c.eyes?.values??[])] : [c.offset];
  for(const [key,b] of Object.entries(c.joints)) {
    if((region(key)==='Face')===face)
      values.push(...b.quaternion.toArray(),b.userData.stretch,b.userData.lid??1);
  }
  return values.map(v=>Math.round(v*1e6)).join(',');
}
const plain = s => String(s).replace(/[_.·/-]/g,' ').toLowerCase();
function el(tag,className,text=''){
  const x=document.createElement(tag);
  x.className=className; x.textContent=text;
  return x;
}

export function library({c,kind,names,choose,faces}) {
  const key=c.type+':'+kind;
  if(!filters.has(key))filters.set(key,{query:'',category:'',selected:new WeakMap()});
  const state=filters.get(key);
  const pack=catalog(c), atlas=cards[c.type]||cards.mallow;
  const isAction=kind==='actions', isFace=kind==='expressions';
  const lookup=isFace ? faces : isAction ? pack.byName : pack.byPose;
  const root=el('div','library'), controls=el('div','library-controls');
  const search=el('input','library-search');
  search.type='search'; search.placeholder='Search '+kind; search.value=state.query;
  search.setAttribute('aria-label',search.placeholder);search.autocomplete='off';
  search.enterKeyHint='search';
  search.onkeydown=e=>{if(e.key==='Enter')search.blur();};
  const groups=el('select','library-filter');
  groups.setAttribute('aria-label','Filter '+kind);
  const options=new Map(), all=[];
  const add=(key,title,delta=1)=>{
    if(!options.has(key))options.set(key,{title,n:0});
    options.get(key).n+=delta;
  };
  add('','All',0);
  if(!isFace){
    add('release25','New in 2.5',0);
    add('release24','New in 2.4',0);
    add('release23','New in 2.3',0);
    add('*','Shared',0);
    if(c.type==='pico')add('@','Pico extras',0);
  }
  add('-','Studio',0);
  for(const name of names){
    const d=lookup[name];
    const category=d?.category || 'Studio';
    const origin=!d?'-' : isFace ? '*' : shared.includes(d)?'*':'@';
    const newest=!isFace && release25.includes(d);
    if(newest)add('release25','New in 2.5');
    const older=!isFace && release24.includes(d);
    if(older)add('release24','New in 2.4');
    const fresh=!isFace && newMotion.has(d);
    if(fresh)add('release23','New in 2.3');
    if(origin!=='-' && !isFace)add(origin,origin==='*'?'Shared':'Pico extras');
    if(origin==='-')add('-','Studio');
    else add(category,category);
    add('','All');
    const haystack=plain([name,category,d?.poseName,d?.name,d?.source,d?.tags].filter(Boolean).join(' '));
    all.push({name,d,category,origin,haystack,fresh,newest,older});
  }
  for(const [val,{title,n}] of options)if(n)groups.add(new Option(title+' · '+n,val));
  groups.value=state.category;
  const output=el('div','library-summary');
  const count=el('span','library-count');
  count.setAttribute('role','status');
  const credits=el('button','library-credit','Sources');
  credits.setAttribute('aria-expanded','false');
  const info=el('div','library-info');
  info.hidden=true;
  credits.onclick=async()=>{
    info.hidden=!info.hidden;
    credits.setAttribute('aria-expanded',String(!info.hidden));
    if(!info.hidden&&!info.textContent) {
      info.textContent='Loading…';
      try{
        const r=await fetch(isFace?'face-credits.txt':'motion-credits.txt');
        if (!r.ok) throw Error();
        info.textContent=(await r.text()).trim();
      } catch { info.textContent='Source details are also in the project README.'; }
    }
  };
  controls.append(search,groups);
  output.append(count,credits);
  const grid=el('div','library-grid');
  if(isFace)grid.classList.add('face-grid');
  root.append(controls,output,info,grid);

  function draw() {
    state.query=search.value;state.category=groups.value;
    const terms=plain(state.query).trim().split(/\s+/);
    const found=all.filter(x=>(!state.category || state.category===x.origin || state.category===x.category || (state.category==='release24' && x.older) || (state.category==='release25' && x.newest) || (state.category==='release23' && x.fresh))
      && terms.every(t=>x.haystack.includes(t)));
    // Lead with the new library. Keep the complete original Studio list.
    const rank=x=>isFace&&c.actorFace&&moods.includes(x.name)?-3:x.newest?-2:x.older?-1:x.fresh?0:x.origin==='@'?1:x.origin==='-'?3:2;
    found.sort((a,b)=>rank(a)-rank(b));
    count.textContent=found.length+' '+kind+' · '+(cast[c.type]?.[0]||c.label||c.type);
    grid.replaceChildren();
    if(!found.length){
      const clear=el('button','clear-filters','No matches · Clear filters');
      clear.onclick=()=>{search.value='';groups.value='';draw();};
      grid.append(clear);return;
    }
    const nodes=document.createDocumentFragment();
    const picked=state.selected.get(c);
    const active=picked && (picked.pending || picked.snapshot===channels(c,kind)) ? picked.name : null;
    for(const {name,d,category,newest} of found) {
      const card=el('button','library-card');
      card.setAttribute('aria-label',name);
      if(name===active)card.classList.add('chosen');
      if(!isFace){
        const tile=atlas?.[kind]?.[name];
        if(Number.isInteger(tile)) {
          const img=el('span','library-preview');
          const {cols,rows}=atlas;
          img.style.backgroundImage='url("thumbs/'+(cards[c.type]?c.type:'mallow')+'-cards.webp")';
          img.style.backgroundSize=(cols*100)+'% '+(rows*100)+'%';
          img.style.backgroundPosition=100*(tile%cols)/(cols-1)+'% '+100*Math.floor(tile/cols)/(rows-1)+'%';
          card.append(img);
        }
      }
      const body=el('span','library-caption');
      body.append(el('span','library-name',name));
      const detail=isAction && d?category+' · '+Number(d.duration.toFixed(1))+'s':category;
      body.append(el('span','library-detail',newest?'New · '+detail:detail));
      card.append(body);
      card.onclick=()=>{
        // Choosing a pose can synchronously rebuild the panel.
        const pick={name,pending:true};
        state.selected.set(c,pick);
        grid.querySelector('.chosen')?.classList.remove('chosen');
        card.classList.add('chosen');
        choose(name);
        pick.snapshot=channels(c,kind);
        pick.pending=false;
      };
      nodes.append(card);
    }
    grid.append(nodes);
  }
  const refresh=()=>{
    draw();
    const panel=root.closest('#panel');
    if(panel)panel.scrollTop=0;
  };
  search.oninput=refresh;groups.onchange=refresh;
  draw();
  return root;
}
