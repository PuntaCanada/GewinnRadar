const prefix='gewinnradar:fold:v1:';
const legacy='gewinnradar:advent:hidden:v1:';
const fallback=new Map();
const valid=(scope,id)=>['advent','editorial'].includes(scope)&&typeof id==='string'&&/^[a-z0-9][a-z0-9-]{2,99}$/.test(id);
export const foldDay=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export function readFold(store,scope,id,now=new Date()){
 if(!valid(scope,id))return 'open';
 const key=prefix+scope+':'+id;
 let value;
 try{value=store.getItem(key);if(value===null&&scope==='advent'&&store.getItem(legacy+id)==='1')value='permanent';}catch{value=fallback.get(key);}
 return value==='permanent'?'permanent':value==='today:'+foldDay(now)?'today':'open';
}
export function writeFold(store,scope,id,state,now=new Date()){
 if(!valid(scope,id)||!['open','today','permanent'].includes(state))return false;
 const key=prefix+scope+':'+id,value=state==='today'?'today:'+foldDay(now):state;
 fallback.set(key,value);
 try{store.setItem(key,value);return true;}catch{return false;}
}
export function foldOrder(items,state){
 return [...items].sort((a,b)=>Number(state(a)==='permanent')-Number(state(b)==='permanent'));
}
export function attachFold(card,g,state,change){
 card.dataset.foldState=state;
 card.dataset.foldId=g.id;
 const title=document.createElement('button');
 title.type='button';title.className='contest-fold-title';
 title.setAttribute('aria-expanded',String(state==='open'));
 title.textContent=(state==='open'?'▾ ':'▸ ')+g.organizer+' – '+g.title+(state==='permanent'?' · dauerhaft eingeklappt':state==='today'?' · heute eingeklappt':state==='done'?' · heute erledigt ✓':'');
 title.addEventListener('click',()=>change(state==='open'?'today':'open'));
 const body=document.createElement('div');body.className='contest-fold-body';
 while(card.firstChild)body.append(card.firstChild);
 body.hidden=state!=='open';
 const actions=document.createElement('div');actions.className='action contest-fold-actions';
 for(const [mode,label] of [['today','Heute einklappen'],['permanent','Dauerhaft einklappen']]){
  const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent=label;button.addEventListener('click',()=>change(mode));actions.append(button);
 }
 body.prepend(actions);card.append(title,body);
}
export function focusFold(root,id){
 [...root.querySelectorAll('[data-fold-id]')].find(card=>card.dataset.foldId===id)?.querySelector('.contest-fold-title')?.focus({preventScroll:true});
}
