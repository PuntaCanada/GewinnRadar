import test from 'node:test';
import assert from 'node:assert/strict';
import {readFold,writeFold,foldOrder,foldDay} from '../public/contest-fold.js';
const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
const before=new Date('2026-12-01T22:59:59Z'),after=new Date('2026-12-01T23:00:00Z');
test('Berlin midnight resets today only in both scopes',()=>{
 for(const scope of ['advent','editorial']){
 const s=store();assert.equal(readFold(s,scope,'example',before),'open');
 assert.equal(writeFold(s,scope,'example','today',before),true);
 assert.equal(readFold(s,scope,'example',before),'today');
 assert.equal(readFold(s,scope,'example',after),'open');
 writeFold(s,scope,'example','permanent',before);
 assert.equal(readFold(s,scope,'example',after),'permanent');
 writeFold(s,scope,'example','open',after);
 assert.equal(readFold(s,scope,'example',after),'open');
 }
 assert.notEqual(foldDay(before),foldDay(after));
});
test('legacy hidden calendar migrates without touching checkmarks',()=>{
 const s=store();s.setItem('gewinnradar:advent:hidden:v1:example','1');
 s.setItem('gewinnradar:advent:completed:v1:example:2026-12-01','1');
 assert.equal(readFold(s,'advent','example',before),'permanent');
 assert.equal(readFold(s,'editorial','example',before),'open');
 writeFold(s,'advent','example','open',before);
 assert.equal(readFold(s,'advent','example',after),'open');
 assert.equal(s.getItem('gewinnradar:advent:completed:v1:example:2026-12-01'),'1');
});
test('permanent entries move last without altering other order',()=>{
 assert.deepEqual(foldOrder(['a','b','c','d'],x=>x==='a'||x==='c'?'permanent':x==='b'?'today':'open'),['b','d','a','c']);
 assert.equal(writeFold(store(),'advent','../bad','today'),false);
});
