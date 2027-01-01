import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {adventCountdown,adventHeading,adventChecklistSources,checklistState,operatorApprovedSources,allowsDirectParticipation,berlinDay,dailyState,todayAdventCalendars,readDayDone,writeDayDone,readAdventHidden,writeAdventHidden} from '../public/advent-daily.js';
const data=JSON.parse(readFileSync(new URL('./fixtures/advent-november-2026.json',import.meta.url),'utf8'));
const at=(s)=>new Date(s);
test('2026 verified Advent sources are distinct from old candidates and uncertain sources',()=>{
 assert.equal(data.confirmed.length,56);
 for(const id of ['advosoft-legal-advent-2026','bobblume-netzlehrer-advent-2026','yellowchair-advent-2026','boerde-therme-advent-2026','dgta-advent-2026','hairloft-loxstedt-advent-2026'])assert.ok(data.confirmed.some(x=>x.id===id));
 assert.match(data.confirmed.find(x=>x.id==='yellowchair-advent-2026').note,/nur 15 echte Gewinnverlosungen/);
 assert.match(data.confirmed.find(x=>x.id==='boerde-therme-advent-2026').note,/an ausgewählten Tagen/);
 assert.match(data.confirmed.find(x=>x.id==='stadtgaertner-advent-2026').requirements,/Keine Kauf- oder Newsletterpflicht/);
 assert.match(data.confirmed.find(x=>x.id==='urlaubsguru-advent-2026').note,/widerspricht sich/);
 assert.match(data.confirmed.find(x=>x.id==='gipfelfieber-advent-2026').note,/Sponsoren/);
 assert.match(data.confirmed.find(x=>x.id==='bsw-advent-2026').requirements,/BSW-Mitgliedschaft/);
 assert.equal(data.confirmed.filter(x=>['hager-advent-2026','reifen-mueller-advent-2026','entenkoje-advent-2026','adac-instagram-advent-2026','dm-advent-2026','mdr-sachsenradio-advent-2026'].includes(x.id)).length,6);
 const pilot=data.confirmed.find(g=>g.id==='pilot-advent-2026');
 const draco=data.confirmed.find(g=>g.id==='draco-advent-2026');
 assert.deepEqual(pilot.participation_days,[1,3,5,9,16,19,22,24]);
 assert.deepEqual(draco.participation_days,[1,6,18,24]);
 assert.match(pilot.note,/22.12.*Newsletter/);
 assert.match(draco.note,/NUR VIER VERLOSUNGSTAGE/);
 assert.match(data.confirmed.find(x=>x.id==='mueller-app-advent-2026').requirements,/nicht jeder Tag ist eine Verlosung/);
 assert.match(data.confirmed.find(x=>x.id==='supernurse-advent-2026').note,/Gesamtverlosung/);
 const aldi=data.confirmed.find(x=>x.id==='aldi-nord-advent-2026');
 assert.ok(aldi&&/Kassenbon/.test(aldi.requirements));
 const pooled=data.confirmed.find(x=>x.id==='athletes-blood-advent-2026');
 assert.match(pooled.note,/KEINE 24 separaten Tagesgewinne/);
 assert.equal(data.review_candidates.length,34);
 assert.ok(data.confirmed.every(g=>g.source_audit.status==='confirmed'&&g.starts_on==='2026-12-01'&&g.ends_on==='2026-12-24'));
 assert.ok(data.confirmed.every(g=>new URL(g.url).protocol==='https:'&&new URL(g.terms_url).protocol==='https:'));
 assert.ok(!data.confirmed.some(g=>g.id==='kaufland-advent-2026'));
 assert.equal(todayAdventCalendars(data,at('2026-11-30T12:00:00+01:00')).length,0);
 assert.equal(todayAdventCalendars(data,at('2026-12-01T10:00:00+01:00')).length,data.confirmed.filter(allowsDirectParticipation).length);
 assert.equal(todayAdventCalendars(data,at('2026-12-25T10:00:00+01:00')).length,0);
});
test('Advent 2026 cannot silently double-count a source or promote unverified old-year material',()=>{
 const ids=[...data.confirmed,...data.review_candidates].map(x=>x.id);
 assert.equal(new Set(ids).size,ids.length,'calendar and pending candidate ids must be unique');
 assert.ok(data.confirmed.every(x=>/^https:\/\//.test(x.source_audit.evidence_url)));
 assert.ok(data.confirmed.every(x=>['2026-11-21','2026-11-22','2026-11-23','2026-11-24'].includes(x.source_audit.checked_on)));
 assert.ok(data.confirmed.every(x=>!x.id.endsWith('2025')),'prior year cannot be counted as 2026');
 for(const x of data.review_candidates)assert.ok(!data.confirmed.some(y=>y.id===x.id),'unverified sources never counted as confirmed');
 assert.ok(data.review_candidates.some(x=>x.id==='holidaycheck-advent-2026'),'2025 page stays pending');
});

test('Berlin day respects midnight independently of browser timezone',()=>{
 assert.equal(berlinDay(at('2026-11-30T23:30:00Z')),'2026-12-01');
 assert.equal(berlinDay(at('2026-12-01T23:30:00Z')),'2026-12-02');
});
test('daily deadline only enforced when independently supported, never invented',()=>{
 const agravis=data.confirmed.find(g=>g.id==='agravis-advent-2026');
 const joska=data.confirmed.find(g=>g.id==='joska-advent-2026');
 const sz=data.confirmed.find(g=>g.id==='sz-advent-2026');
 const online=data.confirmed.find(g=>g.id==='t-online-advent-2026');
 const hair=data.confirmed.find(g=>g.id==='hairloft-loxstedt-advent-2026');
 assert.equal(dailyState(hair,at('2026-12-01T23:58:59+01:00')),'today');
 assert.equal(dailyState(hair,at('2026-12-01T23:59:00+01:00')),'deadline-passed');
 const pilot=data.confirmed.find(g=>g.id==='pilot-advent-2026');
 const draco=data.confirmed.find(g=>g.id==='draco-advent-2026');
 assert.equal(dailyState(pilot,at('2026-12-02T12:00:00+01:00')),'outside');
 assert.equal(dailyState(pilot,at('2026-12-03T12:00:00+01:00')),'today');
 assert.equal(dailyState(draco,at('2026-12-02T12:00:00+01:00')),'outside');
 assert.equal(dailyState(draco,at('2026-12-06T12:00:00+01:00')),'today');
 assert.equal(dailyState(joska,at('2026-12-01T07:59:00+01:00')),'not-open-yet');
 assert.equal(dailyState(joska,at('2026-12-01T08:00:00+01:00')),'today');
 assert.equal(dailyState(joska,at('2026-12-01T17:01:00+01:00')),'deadline-passed');
 assert.equal(dailyState(agravis,at('2026-12-03T23:59:00+01:00')),'today');
 assert.equal(dailyState(agravis,at('2026-12-03T23:59:30+01:00')),'today');
 assert.equal(dailyState(agravis,at('2026-12-04T00:00:00+01:00')),'today');
 assert.equal(dailyState(sz,at('2026-12-03T23:59:00+01:00')),'today');
 assert.equal(dailyState(online,at('2026-12-03T23:59:30+01:00')),'today','t-online cutoff not officially specified');
});
test('today marks are local, day-isolated, erasable, and cannot create arbitrary keys',()=>{
 const m=new Map(),store={getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 assert.equal(writeDayDone(store,'joska-advent-2026','2026-12-01',true),true);
 assert.equal(readDayDone(store,'joska-advent-2026','2026-12-01'),true);
 assert.equal(readDayDone(store,'joska-advent-2026','2026-12-02'),false);
 assert.equal(readDayDone(store,'agravis-advent-2026','2026-12-01'),false);
 assert.equal(writeDayDone(store,'../api/admin','2026-12-01',true),false);
 assert.equal(writeDayDone(store,'joska-advent-2026','2026-12-25',true),false);
 assert.equal(m.size,1);
 assert.equal(writeDayDone(store,'joska-advent-2026','2026-12-01',false),true);
 assert.equal(m.size,0);
});

test('hidden Advent calendars persist by stable ID, can be restored and reject invalid IDs',()=>{
 const m=new Map(),store={getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 const id='joska-advent-2026';
 assert.equal(readAdventHidden(store,id),false);
 assert.equal(writeAdventHidden(store,id,true),true);
 assert.equal(readAdventHidden(store,id),true);
 assert.equal(readAdventHidden(store,'agravis-advent-2026'),false);
 assert.equal(writeAdventHidden(store,'../api/admin',true),false);
 assert.equal(m.size,1);
 assert.equal(writeAdventHidden(store,id,false),true);
 assert.equal(readAdventHidden(store,id),false);
 assert.equal(m.size,0);
});

test('current Advent catalog separates candidates from verified sources',()=>{
 const current=JSON.parse(readFileSync(new URL('../public/advent-calendars-2026.json',import.meta.url),'utf8'));
 const ids=[...current.confirmed,...current.review_candidates].map(g=>g.id);
 assert.equal(new Set(ids).size,ids.length);
 for(const g of current.confirmed){
  if(g.source_audit.status==='operator_approved'){assert.equal(g.operator_approved,true);assert.match(g.note,/nicht vollständig unabhängig verifiziert/);assert.equal(g.starts_on,null);assert.equal(g.ends_on,null);continue;}
  assert.equal(g.source_audit.status,'confirmed');
  assert.match(g.source_audit.checked_on,/^2026-\d{2}-\d{2}$/);
  assert.equal(g.starts_on,'2026-12-01');assert.equal(g.ends_on,'2026-12-24');
  assert.ok(!g.id.endsWith('2025'));
  for(const url of [g.url,g.terms_url,g.source_audit.evidence_url])assert.equal(new URL(url).protocol,'https:');
 }
 assert.equal(todayAdventCalendars(current,at('2026-12-01T10:00:00+01:00')).length,current.confirmed.filter(g=>g.source_audit.status==='confirmed'&&allowsDirectParticipation(g)).length);
 assert.equal(todayAdventCalendars(current,at('2026-12-25T10:00:00+01:00')).length,0);
});

test('current calendar includes requested sources and excludes mandatory social entries',()=>{const current=JSON.parse(readFileSync(new URL('../public/advent-calendars-2026.json',import.meta.url),'utf8'));const visible=todayAdventCalendars(current,at('2026-12-01T12:00:00+01:00'));for(const id of ['lotto-berlin-advent-2026','holidaycheck-advent-2026','coppenrath-wiese-advent-2026','infra-fuerth-advent-2026'])assert.ok(visible.some(g=>g.id===id),id);for(const id of ['joska-advent-2026','babor-advent-2026','adac-instagram-advent-2026'])assert.ok(!visible.some(g=>g.id===id),id);});

test('operator-approved sources are visible as neutral links, never verified daily entries',()=>{
 const current=JSON.parse(readFileSync(new URL('../public/advent-calendars-2026.json',import.meta.url),'utf8'));
 const ids=['alternate-advent-2026','douglas-advent-2026','camp-david-soccx-xmas-2026','caracalla-advent-2026','casio-advent-2026','ndr-advent-2026'];
 assert.deepEqual(operatorApprovedSources(current).map(g=>g.id).sort(),ids.sort());
 assert.ok(todayAdventCalendars(current,at('2026-12-04T12:00:00+01:00')).every(g=>!ids.includes(g.id)));
 assert.equal(operatorApprovedSources({confirmed:[{...operatorApprovedSources(current)[0],operator_approved:false}]}).length,0);
 assert.equal(operatorApprovedSources({confirmed:[{...operatorApprovedSources(current)[0],url:'http://example.com'}]}).length,0);
});

test('manual approvals share daily checklist without becoming verified daily draws',()=>{
 const current=JSON.parse(readFileSync(new URL('../public/advent-calendars-2026.json',import.meta.url),'utf8'));
 const list=adventChecklistSources(current), manual=operatorApprovedSources(current);
 assert.equal(new Set(list.map(g=>g.id)).size,list.length);
 for(const g of manual){assert.ok(list.some(x=>x.id===g.id));assert.equal(checklistState(g,at('2026-12-04T12:00:00+01:00')),'today');assert.equal(checklistState(g,at('2026-12-25T12:00:00+01:00')),'outside');assert.ok(!todayAdventCalendars(current,at('2026-12-04T12:00:00+01:00')).some(x=>x.id===g.id));}
});


test('Berlin calendar countdown and archive label keep old seasons distinct',()=>{
 assert.deepEqual(adventCountdown(at('2027-01-01T00:00:00+01:00')),{year:2027,days:334,inSeason:false});
 assert.equal(adventCountdown(at('2027-11-30T23:59:59+01:00')).days,1);
 assert.deepEqual(adventCountdown(at('2027-12-01T00:00:00+01:00')),{year:2027,days:0,inSeason:true});
 assert.equal(adventCountdown(at('2027-12-25T00:00:00+01:00')).year,2028);
 assert.match(adventHeading(2026,'2027-01-01',false),/Archiv 2026.*zum Anzeigen klicken/);
 assert.match(adventHeading(2027,'2027-11-01',true),/Vorschau 2027.*zum Einklappen klicken/);
 assert.match(adventHeading(2027,'2027-12-01',true),/Adventskalender 2027/);
 const catalog=JSON.parse(readFileSync(new URL('../public/advent-calendars-2026.json',import.meta.url),'utf8'));
 assert.equal(todayAdventCalendars(catalog,at('2027-01-01T00:00:00+01:00')).length,0);
});
