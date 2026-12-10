import test from 'node:test';
import assert from 'node:assert/strict';
import {seriesKey,exportPriorities,priorityResearchQueue,validateList,readPriorities,savePriorities,mergePriorities,selectionFromBrowser,priorityOrder,adventSeason,validAdventDay,seasonMatchesId,verifiedSeasonCatalog} from '../public/advent-priorities.js';
import {readDayDone,writeDayDone} from '../public/advent-daily.js';
const g=(id,extra={})=>({id,title:id,organizer:'Example',...extra});
const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
test('same series across years or an explicit editorial alias',()=>{assert.equal(seriesKey(g('alpha-advent-2026')),seriesKey(g('alpha-advent-2027')));assert.equal(seriesKey(g('new-id-2027',{series_id:'alpha-advent'})),'alpha-advent');assert.equal(seriesKey(g('../invalid')),null)});
test('snapshot excludes permanently folded calendars; import is additive and rejects invalid IDs',()=>{const a=g('alpha-advent-2026'),b=g('beta-advent-2026'),s=store();assert.equal(readPriorities(s),null);const selected=selectionFromBrowser([a,b],x=>x===b);assert.equal(selected.length,1);savePriorities(s,selected);assert.deepEqual(readPriorities(s),selected);const imported=validateList({schema_version:1,calendars:[{...selected[0],url:'javascript:bad'},...selected]});assert.deepEqual(imported,selected);assert.throws(()=>validateList({schema_version:1,calendars:[{...selected[0],series_id:'../bad'}]}));assert.equal(mergePriorities(selected,selectionFromBrowser([b],()=>false)).length,2)});
test('priority sorting does not modify source; old and new marks remain independent',()=>{const s=store(),a=g('alpha-advent-2026'),next=g('alpha-advent-2027'),b=g('beta-advent-2027'),rows=[b,next];assert.deepEqual(priorityOrder(rows,selectionFromBrowser([a],()=>false)),[next,b]);assert.deepEqual(rows,[b,next]);assert.equal(writeDayDone(s,a.id,'2026-12-01',true),true);assert.equal(writeDayDone(s,a.id,'2027-12-01',true),false);assert.equal(readDayDone(s,next.id,'2027-12-01'),false);assert.equal(writeDayDone(s,next.id,'2027-12-01',true),true);assert.equal(readDayDone(s,a.id,'2026-12-01'),true);assert.equal(writeDayDone(s,next.id,'2027-12-01',false),true);assert.equal(readDayDone(s,a.id,'2026-12-01'),true)});
test('season changes in November; current evidence and HTTPS links required for 2027',()=>{assert.equal(adventSeason('2027-10-31'),2026);assert.equal(adventSeason('2027-11-01'),2027);assert.equal(validAdventDay('2027-12-25'),false);assert.equal(seasonMatchesId('alpha-advent-2026','2027-12-01'),false);const a=g('alpha-advent-2027',{starts_on:'2027-12-01',ends_on:'2027-12-24',url:'https://example.org/calendar',terms_url:'https://example.org/terms',source_audit:{status:'confirmed',checked_on:'2027-11-20',evidence_url:'https://example.org/proof'}});assert.deepEqual(verifiedSeasonCatalog({schema_version:1,confirmed:[a,a,{...a,id:'beta-advent-2026'},{...a,id:'beta-advent-2027',url:'http://example.org'},{...a,id:'gamma-advent-2027',source_audit:{...a.source_audit,checked_on:'2026-11-20'}}]},2027).confirmed,[a])});

test('24 selected calendars migrate without touching 2026 checkmarks or folds',()=>{
 const s=store(),rows=Array.from({length:40},(_,i)=>g('calendar-'+i+'-2026'));
 for(let i=24;i<40;i++)s.setItem('gewinnradar:fold:v1:advent:'+rows[i].id,'permanent');
 writeDayDone(s,rows[0].id,'2026-12-01',true);
 const selected=selectionFromBrowser(rows,x=>s.getItem('gewinnradar:fold:v1:advent:'+x.id)==='permanent');
 assert.equal(selected.length,24);savePriorities(s,selected);
 assert.equal(readDayDone(s,rows[0].id,'2026-12-01'),true);
 assert.equal(s.getItem('gewinnradar:fold:v1:advent:'+rows[39].id),'permanent');
 assert.deepEqual(validateList(JSON.parse(exportPriorities(selected))),selected);
 const queue=priorityResearchQueue(JSON.parse(exportPriorities(selected)),{confirmed:rows},2027);
 assert.equal(queue.priorities.length,24);assert.equal(queue.priorities[0].historical_calendar_id,rows[0].id);
 assert.ok(queue.priorities.every(x=>x.status==='pending_revalidation'));
});
test('research queue preserves order and unknown series without trusting imported links',()=>{
 const a=g('alpha-advent-2026',{url:'https://example.org/old',terms_url:'https://example.org/old-terms'}),b=g('unknown-advent-2026');
 const list=selectionFromBrowser([b,a],()=>false);
 const queue=priorityResearchQueue({schema_version:1,calendars:list.map(x=>({...x,url:'javascript:bad'}))},{confirmed:[a]},2027);
 assert.equal(queue.priorities[0].historical_url,null);
 assert.equal(queue.priorities[1].historical_url,a.url);
 assert.throws(()=>priorityResearchQueue({schema_version:1,calendars:list},{confirmed:[a,a]},2027));
});
test('future catalog rejects null, impossible and not-yet-observed evidence',()=>{
 const a=g('alpha-advent-2027',{starts_on:'2027-12-01',ends_on:'2027-12-24',url:'https://example.org/calendar',terms_url:'https://example.org/terms',source_audit:{status:'confirmed',checked_on:'2027-11-20',evidence_url:'https://example.org/proof'}});
 const invalid={...a,id:'invalid-advent-2027',source_audit:{...a.source_audit,checked_on:'2027-02-30'}};
 const future={...a,id:'future-advent-2027',source_audit:{...a.source_audit,checked_on:'2027-11-22'}};
 assert.deepEqual(verifiedSeasonCatalog({schema_version:1,confirmed:[null,invalid,future,a]},2027,undefined,'2027-11-21').confirmed,[a]);
});
