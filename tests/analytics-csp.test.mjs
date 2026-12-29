import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('allow only the existing Cloudflare analytics script and collection path',async()=>{
 const headers=await readFile(new URL('../public/_headers',import.meta.url),'utf8');
 const csp=headers.split('\n').find(line=>line.includes('Content-Security-Policy:')).split(': ')[1];
 const directives=Object.fromEntries(csp.split(';').map(part=>{const [key,...values]=part.trim().split(/\s+/);return [key,values]}));
 assert.deepEqual(directives,{'default-src':["'self'"],'script-src':["'self'",'https://static.cloudflareinsights.com/beacon.min.js'],'style-src':["'self'"],'connect-src':["'self'",'https://cloudflareinsights.com/cdn-cgi/rum'],'img-src':["'self'",'data:'],'frame-ancestors':["'none'"],'base-uri':["'none'"],'form-action':["'self'"]});
 assert.ok((await readFile(new URL('../public/datenschutz.html',import.meta.url),'utf8')).includes('Cloudflare Web Analytics'));
});
