import {readFold,writeFold,attachFold,focusFold} from './contest-fold.js';
import {seriesKey,readPriorities,savePriorities,exportPriorities,validateList,mergePriorities,selectionFromBrowser,priorityOrder,adventSeason,validAdventDay,seasonMatchesId,verifiedSeasonCatalog} from './advent-priorities.js';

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
const validDay=validAdventDay;
const key=(id,day)=>safeId(id)&&validDay(day)&&seasonMatchesId(id,day)?DAY_PREFIX+id+':'+day:null;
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
 if(!safeId(id)||!validDay(day)||!seasonMatchesId(id,day))return false;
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
 if(!key(id,date))return false;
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
 return g.source_audit?.status==='operator_approved'?(validDay(berlinDay(now))&&berlinDay(now).startsWith('2026-')?'today':'outside'):dailyState(g,now);
}
const byId=id=>document.getElementById(id);
function storage(){
 try{return window.localStorage}catch{return {getItem(){throw Error('disabled')},setItem(){throw Error('disabled')},removeItem(){throw Error('disabled')}}}
}
const el=(tag,value,cls)=>{const x=document.createElement(tag);if(value!=null)x.textContent=value;if(cls)x.className=cls;return x};
function link(text,url){const a=el('a',text,'btn');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
let cache=null,cacheSeason=2026,archive2026=null,loadSequence=0,sourceUnavailable=false,viewYear=null;
const selectedSeason=(now=new Date())=>viewYear??adventSeason(berlinDay(now));

// Calendar days in Berlin, not elapsed 24-hour intervals (summer time changes).
export function adventCountdown(now=new Date()){
 const day=berlinDay(now),year=Number(day.slice(0,4)),inDecember=day>=year+'-12-01'&&day<=year+'-12-31';
 const target=inDecember&&day>year+'-12-24'?year+1:year;
 const days=Math.max(0,Math.round((Date.parse(target+'-12-01')-Date.parse(day))/86400000));
 return {year:target,days,inSeason:inDecember&&day<=year+'-12-24'};
}
export function adventHeading(year,day,open){
 const label=day>year+'-12-24'?'Archiv '+year+' (Tagesübersicht beendet)':day<year+'-12-01'?'Vorschau '+year:'Adventskalender '+year;
 return '🎄 '+(label.startsWith('Adventskalender')?label:'Adventskalender – '+label)+(open?' – zum Einklappen klicken':' – eingeklappt · zum Anzeigen klicken');
}

function getPriorities(){try{return readPriorities(storage())??[]}catch{return []}}
function priorityMessage(message){const status=byId('adventPriorityStatus');if(status)status.textContent=message}
function archiveSelection(data){return selectionFromBrowser(adventChecklistSources(data),g=>readFold(storage(),'advent',g.id)==='permanent')}
function migratePriorities(data){
 try{
  const store=storage();
  if(readPriorities(store)!==null)return;
  const games=adventChecklistSources(data);
  const hasSelection=games.some(g=>store.getItem('gewinnradar:fold:v1:advent:'+g.id)!==null||readAdventHidden(store,g.id)||Array.from({length:24},(_,i)=>'2026-12-'+String(i+1).padStart(2,'0')).some(d=>readDayDone(store,g.id,d)));
  if(hasSelection){const saved=savePriorities(store,archiveSelection(data));priorityMessage(saved.length+' bisher nicht dauerhaft eingeklappte Kalender übernommen. Bitte die Auswahl prüfen.')}
 }catch{priorityMessage('Automatische Übernahme nicht möglich. Die bisherigen Häkchen bleiben unverändert.')}
}
function paintPriorities(year,eligible){
 const root=byId('adventPriorityList'),count=byId('adventPriorityCount');if(!root||!count)return;
 const items=getPriorities(),confirmed=new Set(eligible.filter(g=>g.source_audit?.status==='confirmed').map(seriesKey));
 count.textContent=items.length+' persönliche Prioritäten für kommende Adventsjahre';
 root.replaceChildren();
 for(const g of items){
  const row=el('li');row.append(el('span',g.organizer+' – '+g.title+(year>2026?(confirmed.has(g.series_id)?' · '+year+' bestätigt':' · '+year+' noch nicht bestätigt'):'')+' '));
  const remove=el('button','Entfernen','secondary');remove.type='button';remove.onclick=()=>{try{savePriorities(storage(),(readPriorities(storage())??[]).filter(x=>x.series_id!==g.series_id));paint()}catch{priorityMessage('Speichern fehlgeschlagen.')}};row.append(remove);root.append(row)
 }
 const take=byId('adventPriorityTake');if(take)take.disabled=!archive2026;
 const replace=byId('adventPriorityReplace');if(replace)replace.disabled=!archive2026;
}
function bindPriorityControls(){
 const take=byId('adventPriorityTake');if(take)take.onclick=()=>{if(!archive2026)return;try{const selected=archiveSelection(archive2026);const saved=savePriorities(storage(),mergePriorities(readPriorities(storage())??[],selected));priorityMessage(selected.length+' Kalender aus deiner Browser-Auswahl berücksichtigt; insgesamt '+saved.length+' Prioritäten.');paint()}catch{priorityMessage('Übernahme fehlgeschlagen.')}};
 const replace=byId('adventPriorityReplace');if(replace)replace.onclick=()=>{if(!archive2026)return;try{const selected=archiveSelection(archive2026);if(!window.confirm('Die Prioritätsliste durch '+selected.length+' nicht dauerhaft eingeklappte Kalender aus 2026 ersetzen? Tages-Häkchen bleiben unverändert.'))return;savePriorities(storage(),selected);priorityMessage(selected.length+' Kalender exakt aus der 2026-Auswahl übernommen.');paint()}catch{priorityMessage('Übernahme fehlgeschlagen.')}};
 const out=byId('adventPriorityExport');if(out)out.onclick=()=>{try{const items=readPriorities(storage())??[];const blob=new Blob([exportPriorities(items)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=el('a');a.href=url;a.download='gewinnradar-advent-prioritaeten.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);priorityMessage(items.length+' Prioritäten exportiert. Diese JSON-Datei kannst du für die spätere Quellenprüfung bereitstellen; Tages-Häkchen sind nicht enthalten.')}catch{priorityMessage('Export fehlgeschlagen.')}};
 const picker=byId('adventSeasonView');if(picker)picker.onchange=()=>{const current=adventSeason(berlinDay()),value=Number(picker.value);viewYear=picker.value!==''&&Number.isInteger(value)&&value>=2026&&value<current?value:null;updateAdventDisclosure();loadAdvent()};
 const input=byId('adventPriorityImport');if(input)input.onchange=async()=>{const file=input.files?.[0];if(!file)return;try{if(file.size>500000)throw Error('Datei zu groß');const items=validateList(JSON.parse(await file.text()));const saved=savePriorities(storage(),mergePriorities(readPriorities(storage())??[],items));priorityMessage(saved.length+' Prioritäten gespeichert. Vorhandene Häkchen bleiben unverändert.');paint()}catch{priorityMessage('Import abgelehnt: ungültige Datei oder Speichern blockiert.')}finally{input.value=''}};
}

function paint(now=new Date()){
 const root=byId('adventToday'),status=byId('adventTodayStatus'),count=byId('adventTodayCount'),candidate=byId('adventCandidates');
 if(!root||!status||!count||!cache)return;
 const day=berlinDay(now),year=cacheSeason,isDec=validDay(day)&&day.startsWith(year+'-'),onlyToday=byId('adventOnlyToday')?.checked;
 const seasonEnded=day>year+'-12-24';
 const todayFilter=byId('adventOnlyToday')?.closest('label');if(todayFilter)todayFilter.classList.toggle('hidden',seasonEnded);
 const state=g=>adventFoldState(storage(),g.id,now);
 const completed=g=>isDec&&readDayDone(storage(),g.id,day);
 const eligible=adventChecklistSources(cache);
 paintPriorities(year,eligible);
 const priorities=getPriorities();
 const visible=eligible.filter(g=>state(g)!=='permanent');
 const hiddenCount=eligible.length-visible.length;
 
 const hiddenInfo=byId('adventHiddenCount');
 if(hiddenInfo)hiddenInfo.textContent=hiddenCount+' Kalender dauerhaft eingeklappt · jederzeit wieder aufklappbar';
 const today=eligible.map(g=>({...g,today_state:checklistState(g,now)})).filter(g=>g.today_state==='today'&&state(g)!=='permanent'),done=today.filter(g=>readDayDone(storage(),g.id,day)).length;
 count.textContent=seasonEnded?eligible.length+' Kalender im Adventarchiv '+year:isDec?done+' von '+today.length+' heutigen Kalender-Checks erledigt':'Bereits '+eligible.length+' Kalender für Dezember '+year;
 const dates=Array.from({length:24},(_,i)=>year+'-12-'+String(i+1).padStart(2,'0'));
 const monthDone=visible.reduce((n,g)=>n+dates.filter(d=>readDayDone(storage(),g.id,d)).length,0);
 const monthCount=byId('adventMonthCount');if(monthCount)monthCount.textContent='Dein Dezember-Fortschritt: '+monthDone+' von '+(visible.length*24)+' Tagesfeldern markiert (dauerhaft eingeklappte Kalender nicht mitgezählt).';
 root.replaceChildren();
 for(const g of adventFoldOrder((year>2026?priorityOrder(eligible,priorities):eligible).map(g=>({...g,today_state:checklistState(g,now)})),state,completed)){
  const folded=state(g);
  const doneMark=isDec&&readDayDone(storage(),g.id,day);
  if(isDec&&folded==='open'&&onlyToday&&g.today_state!=='today'&&!doneMark)continue;
  // Today's completed entries remain restorable even with the open-only filter.
  // The open-only filter no longer removes today's completed compact rows.
  const card=el('article',null,'game advent-card');
  const manual=g.source_audit?.status==='operator_approved';
  const tag=seasonEnded?'Adventarchiv · Dezember-Türchen beendet':manual?'Manuell freigegeben · Tagesangebot selbst prüfen':g.today_state==='deadline-passed'?'Heutige Standardfrist vorbei':g.today_state==='not-open-yet'?'Heutiges Türchen noch nicht geöffnet':isDec?'Heute beim Veranstalter prüfen':'Bestätigt für Dezember '+year+' · noch nicht offen';
  card.append(el('span',tag,manual?'pill warn':'pill'),el('h3',g.title),el('p',g.organizer+' · '+g.requirements));
  const deadline=g.daily_deadline||{};
  let msg='Tagesfrist nicht unabhängig bestätigt – auf Originalseite prüfen';
  if(deadline.type==='next_day')msg='Tagesfrist laut Veranstalter in der Regel Folgetag '+deadline.time+' Uhr – am Türchen bestätigen';
  else if(deadline.time&&deadline.certainty!=='not_verified')msg='Reguläre Tagesfrist '+deadline.time+' Uhr'+(deadline.certainty==='confirmed'?'':' – mögliche Abweichung im Originalbeitrag');
  if(Array.isArray(g.participation_days))msg='Nur am '+g.participation_days.map(d=>String(d).padStart(2,'0')+'.12.').join(', ')+' · '+msg;
  card.append(el('p',msg,'meta'),el('p',g.note,'notes'));
  if(/newsletter|werbe|marketing/i.test(g.requirements+' '+g.note))card.append(el('p','Werbe-/Newsletter-Bedingungen im Hinweis unbedingt beachten.','notes'));
  if(!manual&&g.today_state==='outside'&&isDec)card.append(el('p','Heute keine Verlosung bei diesem Veranstalter.','meta'));

  const links=el('div',null,'action');links.append(link(seasonEnded?'Historische Originalseite ansehen':manual?'Originalseite ansehen':g.today_state==='today'?'Türchen beim Veranstalter öffnen':'Originalseite ansehen',g.url),link(seasonEnded?'Historische Bedingungen ansehen':'Regeln und Datenschutz prüfen',g.terms_url));card.append(links);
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
  const dates=Array.from({length:24},(_,i)=>year+'-12-'+String(i+1).padStart(2,'0'));
  const doneDays=dates.filter(d=>readDayDone(storage(),g.id,d)).length;
  const heading=el('p','Dein Dezember: '+doneDays+' von 24 Tagen markiert','advent-day-summary');
  const grid=el('div',null,'advent-day-grid');grid.setAttribute('role','group');grid.setAttribute('aria-label','Teilnahmetage für '+g.title);
  for(const date of dates){const n=Number(date.slice(-2)),lab=el('label',null,'advent-day-cell'),check=document.createElement('input');check.type='checkbox';check.checked=readDayDone(storage(),g.id,date);check.setAttribute('aria-label',n+'. Dezember '+year+': '+(manual?'Tagescheck bei ':'Teilnahme bei ')+g.title+' markieren');lab.append(el('span',String(n).padStart(2,'0')),check);check.addEventListener('change',()=>{if(!markAdventDay(storage(),g.id,date,check.checked)){const warning=byId('adventStorageStatus');if(warning)warning.textContent='Lokales Speichern blockiert: Häkchen können beim Neuladen verloren gehen.';}paint(new Date());const refreshed=Array.from(root.querySelectorAll('.advent-card')).find(card=>card.dataset.foldId===g.id);const next=Array.from(refreshed?.querySelectorAll('input[aria-label]')??[]).find(input=>input.getAttribute('aria-label')===check.getAttribute('aria-label'));if(next&&!next.closest('[hidden]'))next.focus({preventScroll:true});else focusFold(root,g.id)});grid.append(lab)}
  card.append(heading,grid);
  const priority=el('label',null,'guest-checkrow'),remember=document.createElement('input');remember.type='checkbox';remember.checked=priorities.some(x=>x.series_id===seriesKey(g));priority.append(remember,el('span','Für kommende Adventsjahre priorisieren'));remember.addEventListener('change',()=>{try{const list=(readPriorities(storage())??[]).filter(x=>x.series_id!==seriesKey(g));savePriorities(storage(),remember.checked?mergePriorities(list,selectionFromBrowser([g],()=>false)):list);paint();focusFold(root,g.id)}catch{remember.checked=!remember.checked;priorityMessage('Speichern fehlgeschlagen.')}});card.append(priority);
  attachFold(card,g,folded,next=>{const instant=new Date();const saved=writeFold(storage(),'advent',g.id,next,instant);const reopened=validDay(berlinDay(instant))&&seasonMatchesId(g.id,berlinDay(instant))?setAdventReopened(storage(),g.id,berlinDay(instant),next==='open'&&readDayDone(storage(),g.id,berlinDay(instant))):true;if(!saved||!reopened){const warning=byId('adventStorageStatus');if(warning)warning.textContent='Lokales Speichern blockiert.';}paint(new Date());focusFold(root,g.id);});
  root.append(card);
 }
 if(!root.children.length){
  const filtered=hiddenCount>0||(isDec&&onlyToday);
  root.append(el('p',filtered?'Keine Kalender mit diesen Filtern sichtbar. Entferne einen Filter, um weitere Kalender zu sehen.':isDec?'Für heute sind keine bestätigten Kalender verfügbar.':seasonEnded?'Im Adventarchiv sind keine bestätigten Kalender verfügbar.':'Die '+year+'er Tageskalender starten am 1. Dezember.','small'));
 }
 status.textContent=sourceUnavailable?'Für '+year+' ist noch keine aktuelle Kalenderliste verfügbar. Prioritäten bleiben gespeichert; alte Links werden nicht als aktuell angezeigt.':seasonEnded?'Archiv: Die Dezember-Tagesübersicht '+year+' ist beendet. Abweichende Fristen für einzelne Aktionen stehen in den Teilnahmebedingungen.':isDec?'Heute: '+day+' (Europe/Berlin). Tagesangebote und Ausnahmen stets beim Veranstalter prüfen. Häkchen wechseln automatisch zum nächsten Tag.':'Vorschau: Noch keine heutige Teilnahme. Kalender aus Vorjahren und ungeprüfte Kandidaten werden nicht als bestätigt gezählt.';

 if(candidate){
  candidate.replaceChildren();
  for(const g of cache.review_candidates||[]){
   const card=el('article',null,'game');card.append(el('span',seasonEnded?'Archiv '+year+' · seinerzeit nicht freigegeben':'Noch nicht als Tagesgewinnspiel bestätigt','pill warn'),el('h3',g.title),el('p',g.reason,'notes'),link('Originalseite prüfen',g.url));candidate.append(card);
  }
 }
}
async function fetchSeason(year){
 const r=await fetch('/advent-calendars-'+year+'.json',{cache:'no-store'});
 if(!r.ok)throw Error('HTTP '+r.status);
 return verifiedSeasonCatalog(await r.json(),year,undefined,berlinDay());
}
export async function loadAdvent(){
 const sequence=++loadSequence,year=selectedSeason();
 // Do not display a prior season's participation links under the new season heading while a request is pending.
 if(cacheSeason!==year){
  cache=null;cacheSeason=year;sourceUnavailable=false;
  byId('adventToday')?.replaceChildren();byId('adventCandidates')?.replaceChildren();
  for(const id of ['adventTodayCount','adventMonthCount','adventHiddenCount','adventTodayStatus']){const node=byId(id);if(node)node.textContent='Adventssaison '+year+' wird geladen …'}
  paintPriorities(year,[]);
 }

 if(year>2026&&!archive2026){try{const old=await fetchSeason(2026);if(sequence!==loadSequence)return;archive2026=old;migratePriorities(old)}catch{}}
 try{
  const data=await fetchSeason(year);if(sequence!==loadSequence)return;
  cache=data;cacheSeason=year;sourceUnavailable=false;
  if(year===2026){archive2026=data;migratePriorities(data)}
  paint();
 }catch{
  if(sequence!==loadSequence)return;
  if(year>2026||!cache||cacheSeason!==year){cache={schema_version:1,confirmed:[],review_candidates:[]};cacheSeason=year;sourceUnavailable=true;paint()}
  else{const s=byId('adventTodayStatus');if(s)s.textContent='Advent-Quellen momentan nicht erreichbar; keine alten Links als aktuell bestätigt.';}
 }
}

// A single visitor-controlled disclosure covers both daily Advent and previews.
// Explicit user preference wins over the December default, including on reload.
const ADVENT_DISCLOSURE_KEY='gewinnradar:advent:expanded:v1';
export function updateAdventDisclosure(now=new Date()){
 const day=berlinDay(now);
 const current=adventSeason(day),year=selectedSeason(now),active=day>=year+'-12-01'&&day<=year+'-12-24';
 const picker=byId('adventSeasonView'),pickerWrap=byId('adventSeasonControls');
 if(picker&&pickerWrap){pickerWrap.hidden=current===2026;if(picker.dataset.currentYear!==String(current)){picker.replaceChildren();const activeOption=el('option','Aktuelle Saison '+current);activeOption.value='';picker.append(activeOption);for(let y=current-1;y>=2026;y--){const option=el('option','Archiv '+y);option.value=String(y);picker.append(option)}picker.dataset.currentYear=String(current)}picker.value=viewYear===null?'':String(viewYear)}
 const countdown=byId('adventCountdown'),next=adventCountdown(now);
 if(countdown)countdown.textContent=next.inSeason?'🎄 Adventskalender '+next.year+' · Die Adventssaison läuft. Individuelle Fristen beachten.':'🎄 Adventskalender '+next.year+' · Noch '+next.days+' '+(next.days===1?'Tag':'Tage')+' bis zum 1. Dezember. Neue Kalender werden erst nach Prüfung bestätigt.';
 const intro=byId('adventSeasonText');if(intro&&day>year+'-12-24')intro.textContent='Archiv '+year+': Die frühere Tagesübersicht bleibt als Orientierung für kommende Adventsjahre erhalten. Keine aktuell bestätigten Türchen; alte Einträge werden nicht als aktive Gewinnspiele gezählt. Deine Häkchen bleiben erhalten.';else if(intro&&year!==2026)intro.textContent='Tageskalender '+year+'. Bestätigte Neuauflagen werden erst nach Prüfung der aktuellen Originalquellen angezeigt. Die persönlichen Prioritäten und Tages-Häkchen bleiben nach Saison getrennt.';else if(intro)intro.textContent='Täglich neue Chancen vom 1. bis 24. Dezember. Nur ausdrücklich belegte Adventskalender 2026 werden hier als bestätigt angezeigt. Jeder Veranstalter hat eigene Fristen, Kontopflichten und Teilnahmebedingungen.';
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
 if(summary)summary.textContent=adventHeading(year,day,details.open);
 // The summary text follows both user clicks and seasonal defaults.
 if(details.dataset.adventSummaryBound!=='1'){
  details.addEventListener('toggle',()=>{const heading=byId('adventAllHeading');if(heading)heading.textContent=adventHeading(selectedSeason(),berlinDay(),details.open)});
  details.dataset.adventSummaryBound='1';
 }
}

if(typeof document!=='undefined'&&byId('adventToday')){
 updateAdventDisclosure();
 bindPriorityControls();
 byId('adventOnlyOpen')?.addEventListener('change',()=>paint());
 byId('adventOnlyToday')?.addEventListener('change',()=>paint());
 loadAdvent();
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){updateAdventDisclosure();loadAdvent()}});
 setInterval(()=>{if(document.visibilityState==='visible'){updateAdventDisclosure();if(cacheSeason!==selectedSeason())loadAdvent();else paint(new Date())}},60000);
}
