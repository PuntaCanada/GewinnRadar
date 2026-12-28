import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyProduction, RETRY_DELAYS_MS } from '../scripts/production-integrity.mjs';

const local = Buffer.from(JSON.stringify({schema_version:1,active:[{id:'current'}]}));
const old = JSON.stringify({schema_version:1,active:[{id:'old'}]});
const url = 'https://gewinnradar.pages.dev/editorial-links-2026.json';
async function run(sequence, delays = [10,20]) {
  const waited = [], seen = [];
  let count = 0;
  const result = await verifyProduction({local,url,delays,
    wait: async ms => { waited.push(ms); },
    request: async (target, opts) => {
      assert.equal(target,url);
      assert.equal(opts.headers['Cache-Control'],'no-cache');
      const value = sequence[Math.min(count++,sequence.length-1)];
      if (value instanceof Error) throw value;
      return new Response(value.body ?? value, {status:value.status ?? 200});
    },
    onAttempt: a => seen.push(a.status)
  });
  return {result, waited, seen, count};
}
test('already current: exactly one request and no waiting', async () => {
  const {result,waited,count} = await run([local.toString()]);
  assert.equal(result.status,'MATCH'); assert.equal(count,1); assert.deepEqual(waited,[]);
  assert.equal(result.attempts.length,1);
});
test('old deployment then exact match resolves without failing', async () => {
  const {result,waited,seen,count} = await run([old,old,local.toString()]);
  assert.equal(result.status,'MATCH'); assert.equal(count,3);
  assert.deepEqual(waited,[10,20]); assert.deepEqual(seen,['MISMATCH','MISMATCH','MATCH']);
  assert.notEqual(result.attempts[0].remote_sha256,result.remote_sha256);
});
test('persistent mismatch remains a failure after bounded retries', async () => {
  const {result,waited,count} = await run([old],RETRY_DELAYS_MS);
  assert.equal(result.status,'MISMATCH'); assert.equal(count,6);
  assert.equal(waited.reduce((a,b)=>a+b,0),120000);
  assert.equal(result.attempts.length,6);
});
test('network and HTTP failures never produce a false match', async () => {
  const {result,seen} = await run([new Error('network'),{body:'unavailable',status:503}]);
  assert.equal(result.status,'UNVERIFIED'); assert.equal(result.http_status,503);
  assert.equal(result.remote_sha256,null); assert.deepEqual(seen,['UNVERIFIED','UNVERIFIED','UNVERIFIED']);
});
test('temporary unavailable response may recover to exact match', async () => {
  const {result,seen} = await run([{body:'unavailable',status:503},local.toString()]);
  assert.equal(result.status,'MATCH'); assert.deepEqual(seen,['UNVERIFIED','MATCH']);
});
test('invalid catalog cannot be accepted', async () => {
  const {result} = await run(['{"schema_version":2,"active":[]}']);
  assert.equal(result.status,'MISMATCH');
});
test('malformed JSON cannot be accepted', async () => {
  const {result} = await run(['not JSON']);
  assert.equal(result.status,'UNVERIFIED');
});
test('identical structure but different bytes is not a match', async () => {
  const {result} = await run([local.toString()+'\n']);
  assert.equal(result.status,'MISMATCH');
});
