import {readFold,writeFold,attachFold,focusFold} from './contest-fold.js';

// Mandatory social participation is never eligible for a public participation card.
export function allowsDirectParticipation(g){
 if(['social','instagram','instagram_tiktok','whatsapp_email','social_posts'].includes(g.participation_type||g.cadence))return false;
 try{const u=new URL(g.url);if(/(^|\.)(instagram\.com|facebook\.com|tiktok\.com|linkedin\.com|whatsapp\.com)$/i.test(u.hostname))return false;if(/teilnahmebedingung|\/rechtliches\//i.test(u.pathname))return false;}catch{return false;}
 const req=String(g.requirements||'');
 if(/instagram|facebook|tiktok|linkedin|whatsapp|social.media/i.test(req)&&!/\b(oder|freiwillig|optional|zusätzliche)\b/i.test(req))return false;
 return true;
}
// Advent 2026 is separate from regular prize draws and from D1.
// Checkmarks are browser-local and isolated by calendar ID AND Berlin date.
const DAY_PREFIX='gewinnradar:advent:completed:v1:';
const fallback=new Set();
const HIDDEN_PREFIX='gewinnradar:advent:hidden:v1:';
const hiddenFallback=new Map();
export function readAdventHidden(store,id){
 if(!safeId(id))return false;
 try{const value=store.getItem(HIDDEN_PREFIX+id);return value==='1'}catch{return hiddenFallback.get(id)===true}
}
export function writeAdventHidden(store,id,hidden){
 if(!safeId(id))return false;
 hiddenFallback.set(id,Boolean(hidden));
 try{if(hidden)store.setItem(HIDDEN_PREFIX+id,'1');else store.removeItem(HIDDEN_PREFIX+id);return true}catch{return false}
}
const safeId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{2,99}$/.test(id);
export const berlinDay=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const validDay=day=>typeof day==='string'&&/^2026-12-(0[1-9]|1[0-9]|2[0-4])$/.test(day);
const key=(id,day)=>safeId(id)&&validDay(day)?DAY_PREFIX+id+':'+day:null;
export function readDayDone(storage,id,day){
 const k=key(id,day);if(!k)return false;
 try{return storage.getItem(k)==='1'}catch{return fallback.has(k)}
}
export function writeDayDone(storage,id,day,done){
 const k=key(id,day);if(!k)return false;
 try{if(done)storage.setItem(k,'1');else storage.removeItem(k);if(done)fallback.add(k);else fallback.delete(k);return true}
 catch{if(done)fallback.add(k);else fallback.delete(k);return false}
}
// A manual reopening lasts for the current day only; participation stays independent.
const REOPEN_PREFIX='gewinnradar:advent:reopened:v1:';
const reopenedFallback=new Map();
export function setAdventReopened(store,id,day,reopened){
 if(!safeId(id)||!validDay(day))return false;
 const k=REOPEN_PREFIX+id,value=reopened?day:'';
 reopenedFallback.set(k,value);
 try{store.setItem(k,value);return true}catch{return false}
}
export function adventFoldState(store,id,now=new Date()){
 const manual=readFold(store,'advent',id,now),day=berlinDay(now);
 if(manual==='permanent'||manual==='today')return manual;
 if(!readDayDone(store,id,day))return 'open';
 let reopened;try{reopened=store.getItem(REOPEN_PREFIX+id)}catch{reopened=reopenedFallback.get(REOPEN_PREFIX+id)}
 return reopened===day?'open':'done';
}
export function adventFoldOrder(items,state,completed){
 const rank=g=>state(g)==='permanent'?2:completed(g)?1:0;
 return [...items].sort((a,b)=>rank(a)-rank(b));
}
export function markAdventDay(store,id,date,done,now=new Date()){
 const saved=writeDayDone(store,id,date,done);
 if(date===berlinDay(now)){
  const reset=setAdventReopened(store,id,date,false);
  // Clearing today's mark must also clear any temporary manual fold.
  const unfolded=readFold(store,'advent',id,now)==='today'?writeFold(store,'advent',id,'open',now):true;
  return saved&&reset&&unfolded;
 }
 return saved;
}
function berlinDateTime(day,time){
 // All Advent events are in CET in December; explicit offsets avoid browser-local clock shifts.
 return new Date(day+'T'+time+':00+01:00').getTime();
}
export function dailyState(game,now=new Date()){
 const day=berlinDay(now);
 if(!validDay(day)||game.starts_on>day||game.ends_on<day)return 'outside';
 if(Array.isArray(game.participation_days)&&!game.participation_days.includes(Number(day.slice(-2))))return 'outside';
 const d=game.daily_deadline||{};
 if(game.open_time&&/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(game.open_time)&&now.getTime()<berlinDateTime(day,game.open_time))return 'not-open-yet';
 if(d.type==='same_day'&&d.time&& /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(d.time)){
  if(d.certainty!=='not_verified'&&now.getTime()>=(berlinDateTime(day,d.time)+(d.exclusive===true?0:60000)))return 'deadline-passed';
 }
 return 'today';
}
export function todayAdventCalendars(data,now=new Date()){
 if(!data||data.schema_version!==1||!Array.isArray(data.confirmed))throw Error('Adventliste ungültig');
 const day=berlinDay(now);
 return data.confirmed.filter(g=>allowsDirectParticipation(g)&&safeId(g.id)&&g.source_audit?.status==='confirmed'&&g.starts_on<=day&&g.ends_on>=day&&
  [g.url,g.terms_url].every(u=>{try{return new URL(u).protocol==='https:'}catch{return false}}))
  .map(g=>({...g,today_state:dailyState(g,now)}));
}
export function operatorApprovedSources(data){
 return (data.confirmed||[]).filter(g=>g.operator_approved===true&&g.source_audit?.status==='operator_approved'&&safeId(g.id)&&allowsDirectParticipation(g)&&[g.url,g.terms_url].every(u=>{try{return new URL(u).protocol==='https:'}catch{return false}}));
}
// Personal checklist dates do not establish verified organizer deadlines.
export function adventChecklistSources(data){
 return [...data.confirmed.filter(g=>allowsDirectParticipation(g)&&safeId(g.id)&&g.source_audit?.status==='confirmed'&&[g.url,g.terms_url].every(u=>{try{return new URL(u).protocol==='https:'}catch{return false}})),...operatorApprovedSources(data)];
}
export function checklistState(g,now=new Date()){
 return g.source_audit?.status==='operator_approved'?(validDay(berlinDay(now))?'today':'outside'):dailyState(g,now);
}
const byId=id=>document.getElementById(id);
function storage(){
 try{return window.localStorage}catch{return {getItem(){throw Error('disabled')},setItem(){throw Error('disabled')},removeItem(){throw Error('disabled')}}}
}
const el=(tag,value,cls)=>{const x=document.createElement(tag);if(value!=null)x.textContent=value;if(cls)x.className=cls;return x};
function link(text,url){const a=el('a',text,'btn');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
let cache=null;
function paint(now=new Date()){
 const root=byId('adventToday'),status=byId('adventTodayStatus'),count=byId('adventTodayCount'),candidate=byId('adventCandidates');
 if(!root||!status||!count||!cache)return;
 const day=berlinDay(now),active=todayAdventCalendars(cache,now),isDec=validDay(day),onlyToday=byId('adventOnlyToday')?.checked;
 const seasonEnded=day>'2026-12-24';
 const state=g=>adventFoldState(storage(),g.id,now);
 const completed=g=>isDec&&readDayDone(storage(),g.id,day);
 const eligible=adventChecklistSources(cache);
 const visible=eligible.filter(g=>state(g)!=='permanent');
 const hiddenCount=eligible.length-visible.length;
 
 const hiddenInfo=byId('adventHiddenCount');
 if(hiddenInfo)hiddenInfo.textContent=hiddenCount+' Kalender dauerhaft eingeklappt · jederzeit wieder aufklappbar';
 const today=eligible.map(g=>({...g,today_state:checklistState(g,now)})).filter(g=>g.today_state==='today'&&state(g)!=='permanent'),done=today.filter(g=>readDayDone(storage(),g.id,day)).length;
 count.textContent=seasonEnded?eligible.length+' Kalender im Adventarchiv 2026':isDec?done+' von '+today.length+' heutigen Kalender-Checks erledigt':'Bereits '+eligible.length+' Kalender für Dezember 2026';
 const dates=Array.from({length:24},(_,i)=>'2026-12-'+String(i+1).padStart(2,'0'));
 const monthDone=visible.reduce((n,g)=>n+dates.filter(d=>readDayDone(storage(),g.id,d)).length,0);
 const monthCount=byId('adventMonthCount');if(monthCount)monthCount.textContent='Dein Dezember-Fortschritt: '+monthDone+' von '+(visible.length*24)+' Tagesfeldern markiert (dauerhaft eingeklappte Kalender nicht mitgezählt).';
 root.replaceChildren();
 for(const g of adventFoldOrder(eligible.map(g=>({...g,today_state:checklistState(g,now)})),state,completed)){
  const folded=state(g);
  const doneMark=isDec&&readDayDone(storage(),g.id,day);
  if(isDec&&folded==='open'&&onlyToday&&g.today_state!=='today'&&!doneMark)continue;
  // Today's completed entries remain restorable even with the open-only filter.
  // The open-only filter no longer removes today's completed compact rows.
  const card=el('article',null,'game advent-card');
  const manual=g.source_audit?.status==='operator_approved';
  const tag=manual?'Manuell freigegeben · Tagesangebot selbst prüfen':seasonEnded?'Adventarchiv · Dezember-Türchen beendet':g.today_state==='deadline-passed'?'Heutige Standardfrist vorbei':g.today_state==='not-open-yet'?'Heutiges Türchen noch nicht geöffnet':isDec?'Heute beim Veranstalter prüfen':'Bestätigt für Dezember 2026 · noch nicht offen';
  card.append(el('span',tag,manual?'pill warn':'pill'),el('h3',g.title),el('p',g.organizer+' · '+g.requirements));
  const deadline=g.daily_deadline||{};
  let msg='Tagesfrist nicht unabhängig bestätigt – auf Originalseite prüfen';
  if(deadline.type==='next_day')msg='Tagesfrist laut Veranstalter in der Regel Folgetag '+deadline.time+' Uhr – am Türchen bestätigen';
  else if(deadline.time&&deadline.certainty!=='not_verified')msg='Reguläre Tagesfrist '+deadline.time+' Uhr'+(deadline.certainty==='confirmed'?'':' – mögliche Abweichung im Originalbeitrag');
  if(Array.isArray(g.participation_days))msg='Nur am '+g.participation_days.map(d=>String(d).padStart(2,'0')+'.12.').join(', ')+' · '+msg;
  card.append(el('p',msg,'meta'),el('p',g.note,'notes'));
  if(/newsletter|werbe|marketing/i.test(g.requirements+' '+g.note))card.append(el('p','Werbe-/Newsletter-Bedingungen im Hinweis unbedingt beachten.','notes'));
  if(!manual&&g.today_state==='outside'&&isDec)card.append(el('p','Heute keine Verlosung bei diesem Veranstalter.','meta'));

  const links=el('div',null,'action');links.append(link(seasonEnded||manual?'Originalseite ansehen':'Türchen beim Veranstalter öffnen',g.url),link('Regeln und Datenschutz prüfen',g.terms_url));card.append(links);
  if(isDec&&g.today_state==='today'){
   const lab=el('label',null,'guest-checkrow');
   const input=document.createElement('input');input.type='checkbox';input.dataset.adventDay=g.id;input.checked=doneMark;
   lab.append(input,el('span',manual?'Heute geprüft / erledigt – nur auf diesem Gerät merken':'Heute teilgenommen – nur auf diesem Gerät merken'));
   input.addEventListener('change',()=>{
    if(!markAdventDay(storage(),g.id,day,input.checked))byId('adventStorageStatus').textContent='Lokales Speichern blockiert: Häkchen können beim Neuladen verloren gehen.';
    paint(new Date());
    const next=root.querySelector('input[data-advent-day="'+g.id+'"]');
    if(next&&!next.closest('[hidden]'))next.focus({preventScroll:true});
    else focusFold(root,g.id);
   });card.append(lab);
  }
  const dates=Array.from({length:24},(_,i)=>'2026-12-'+String(i+1).padStart(2,'0'));
  const doneDays=dates.filter(d=>readDayDone(storage(),g.id,d)).length;
  const heading=el('p','Dein Dezember: '+doneDays+' von 24 Tagen markiert','advent-day-summary');
  const grid=el('div',null,'advent-day-grid');grid.setAttribute('role','group');grid.setAttribute('aria-label','Teilnahmetage für '+g.title);
  for(const date of dates){const n=Number(date.slice(-2)),lab=el('label',null,'advent-day-cell'),check=document.createElement('input');check.type='checkbox';check.checked=readDayDone(storage(),g.id,date);check.setAttribute('aria-label',n+'. Dezember 2026: '+(manual?'Tagescheck bei ':'Teilnahme bei ')+g.title+' markieren');lab.append(el('span',String(n).padStart(2,'0')),check);check.addEventListener('change',()=>{if(!markAdventDay(storage(),g.id,date,check.checked)){const warning=byId('adventStorageStatus');if(warning)warning.textContent='Lokales Speichern blockiert: Häkchen können beim Neuladen verloren gehen.';}paint(new Date());const refreshed=Array.from(root.querySelectorAll('.advent-card')).find(card=>card.querySelector('input[aria-label="'+check.getAttribute('aria-label')+'"]'));const next=refreshed?.querySelector('input[aria-label="'+check.getAttribute('aria-label')+'"]');if(next&&!next.closest('[hidden]'))next.focus({preventScroll:true});else focusFold(root,g.id)});grid.append(lab)}
  card.append(heading,grid);
  attachFold(card,g,folded,next=>{const instant=new Date();const saved=writeFold(storage(),'advent',g.id,next,instant);const reopened=validDay(berlinDay(instant))?setAdventReopened(storage(),g.id,berlinDay(instant),next==='open'&&readDayDone(storage(),g.id,berlinDay(instant))):true;if(!saved||!reopened){const warning=byId('adventStorageStatus');if(warning)warning.textContent='Lokales Speichern blockiert.';}paint(new Date());focusFold(root,g.id);});
  root.append(card);
 }
 if(!root.children.length){
  const filtered=hiddenCount>0||(isDec&&onlyToday);
  root.append(el('p',filtered?'Keine Kalender mit diesen Filtern sichtbar. Entferne einen Filter, um weitere Kalender zu sehen.':isDec?'Für heute sind keine bestätigten Kalender verfügbar.':seasonEnded?'Im Adventarchiv sind keine bestätigten Kalender verfügbar.':'Die 2026er Tageskalender starten am 1. Dezember.','small'));
 }
 status.textContent=seasonEnded?'Archiv: Die Dezember-Tagesübersicht 2026 ist beendet. Abweichende Fristen für einzelne Aktionen stehen in den Teilnahmebedingungen.':isDec?'Heute: '+day+' (Europe/Berlin). Tagesangebote und Ausnahmen stets beim Veranstalter prüfen. Häkchen wechseln automatisch zum nächsten Tag.':'Vorschau: Noch keine heutige Teilnahme. 2025er Kalender und ungeprüfte Kandidaten werden nicht als bestätigt gezählt.';

 if(candidate){
  candidate.replaceChildren();
  for(const g of cache.review_candidates||[]){
   const card=el('article',null,'game');card.append(el('span','Noch nicht als Tagesgewinnspiel bestätigt','pill warn'),el('h3',g.title),el('p',g.reason,'notes'),link('Originalseite prüfen',g.url));candidate.append(card);
  }
 }
}
export async function loadAdvent(){
 try{
  const r=await fetch('/advent-calendars-2026.json',{cache:'no-store'});
  if(!r.ok)throw Error('HTTP '+r.status);
  cache=await r.json();paint();
 }catch{
  const s=byId('adventTodayStatus');if(s)s.textContent='Advent-Quellen momentan nicht erreichbar; keine alten Links als aktuell bestätigt.';
 }
}

// A single visitor-controlled disclosure covers both daily Advent and previews.
// Explicit user preference wins over the December default, including on reload.
const ADVENT_DISCLOSURE_KEY='gewinnradar:advent:expanded:v1';
export function updateAdventDisclosure(now=new Date()){
 const day=berlinDay(now);
 const active=day>='2026-12-01'&&day<='2026-12-24';
 const details=byId('adventAllDetails');
 if(!details)return;
 if(details.dataset.adventInitialized!=='1'){
  let preference=null;
  try{preference=window.localStorage.getItem(ADVENT_DISCLOSURE_KEY)}catch{}
  details.open=preference==='1'?true:preference==='0'?false:active;
  details.dataset.adventInitialized='1';
  // A summary click is an explicit visitor decision. Persist the next state
  // synchronously before navigation/reload; native toggle events may be delayed.
  details.querySelector('summary')?.addEventListener('click',()=>{
   try{window.localStorage.setItem(ADVENT_DISCLOSURE_KEY,details.open?'0':'1')}catch{}
  });
 }
 const summary=byId('adventAllHeading');
 if(summary)summary.textContent=details.open?'🎄 Adventskalender 2026 – zum Einklappen klicken':'🎄 Adventskalender 2026 – eingeklappt · zum Anzeigen klicken';
 // The summary text follows both user clicks and seasonal defaults.
 if(details.dataset.adventSummaryBound!=='1'){
  details.addEventListener('toggle',()=>{const heading=byId('adventAllHeading');if(heading)heading.textContent=details.open?'🎄 Adventskalender 2026 – zum Einklappen klicken':'🎄 Adventskalender 2026 – eingeklappt · zum Anzeigen klicken'});
  details.dataset.adventSummaryBound='1';
 }
}

if(typeof document!=='undefined'&&byId('adventToday')){
 updateAdventDisclosure();
 byId('adventOnlyOpen')?.addEventListener('change',()=>paint());
 byId('adventOnlyToday')?.addEventListener('change',()=>paint());
 loadAdvent();
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){updateAdventDisclosure();loadAdvent()}});
 setInterval(()=>{if(document.visibilityState==='visible'){updateAdventDisclosure();paint(new Date())}},60000);
}
