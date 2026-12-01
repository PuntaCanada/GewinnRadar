import test from 'node:test';
import assert from 'node:assert/strict';
import {adventFoldState,adventFoldOrder,markAdventDay,setAdventReopened,readDayDone} from '../public/advent-daily.js';
import {writeFold} from '../public/contest-fold.js';
const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
const before=new Date('2026-12-02T22:59:59Z'),after=new Date('2026-12-02T23:00:00Z'),day='2026-12-02',id='example';
test('only current Berlin day triggers automatic folding; next day reopens',()=>{
 const s=store();
 markAdventDay(s,id,'2026-12-01',true,before);
 assert.equal(adventFoldState(s,id,before),'open');
 markAdventDay(s,id,day,true,before);
 assert.equal(adventFoldState(s,id,before),'done');
 assert.equal(adventFoldState(s,id,after),'open');
 assert.equal(readDayDone(s,id,day),true);
 assert.equal(readDayDone(s,id,'2026-12-03'),false);
});
test('manual reopening persists for the day, unmarking and remarking reset it',()=>{
 const s=store();markAdventDay(s,id,day,true,before);
 setAdventReopened(s,id,day,true);
 assert.equal(adventFoldState(s,id,before),'open');
 markAdventDay(s,id,day,false,before);
 assert.equal(adventFoldState(s,id,before),'open');
 markAdventDay(s,id,day,true,before);
 assert.equal(adventFoldState(s,id,before),'done');
 writeFold(s,'advent',id,'today',before);
 markAdventDay(s,id,day,false,before);
 assert.equal(adventFoldState(s,id,before),'open');
});
test('permanent folding takes precedence across marks and midnight',()=>{
 const s=store();writeFold(s,'advent',id,'permanent',before);
 markAdventDay(s,id,day,true,before);
 assert.equal(adventFoldState(s,id,before),'permanent');
 assert.equal(adventFoldState(s,id,after),'permanent');
 markAdventDay(s,id,day,false,before);
 assert.equal(adventFoldState(s,id,before),'permanent');
});
test('open before completed before permanent, stable within groups',()=>{
 const states={a:'permanent',b:'done',c:'open',d:'open',e:'today'};
 assert.deepEqual(adventFoldOrder(['a','b','c','d','e'],g=>states[g],g=>['b','d'].includes(g)),['c','e','b','d','a']);
});
