// Read-only, independent Cloudflare Pages integrity check.
// Run in GitHub Actions or locally: node scripts/verify-production.mjs
// Exit 0 = MATCH, 2 = MISMATCH, 3 = UNVERIFIED. Never conflate unavailable with success.
// Never treat a failed fetch as proof of an up-to-date deployment.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { verifyProduction } from './production-integrity.mjs';
const path = 'public/editorial-links-2026.json';
const url = 'https://gewinnradar.pages.dev/editorial-links-2026.json';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const stamp = new Date().toISOString();
// PR checks intentionally compare the production site with the current main,
// not with the unmerged PR branch. On main pushes compare the checked-out file.
const compareMain = process.env.PRODUCTION_COMPARE_MAIN === '1';
const local = compareMain
  ? execFileSync('git',['show','origin/main:'+path],{maxBuffer:4*1024*1024})
  : await readFile(path);
const baselineCommit=compareMain
  ? execFileSync('git',['rev-parse','origin/main'],{encoding:'utf8'}).trim()
  : process.env.GITHUB_SHA || null;
const result = {
  verified_at: stamp, source: url, github_sha: baselineCommit, baseline:compareMain?'github-main-on-pr':'main-checkout',
  local_file: path, local_sha256: hash(local), local_bytes: local.length,
  remote_sha256: null, remote_bytes: null, http_status: null,
  status: 'UNVERIFIED', reason: 'Anfrage wurde nicht abgeschlossen'
};
Object.assign(result, await verifyProduction({local, url, onAttempt: attempt => {
  console.log('Production attempt ' + attempt.number + ': ' + attempt.status +
    ' – ' + attempt.reason + ' (HTTP ' + (attempt.http_status ?? 'n/a') +
    ', SHA-256 ' + (attempt.remote_sha256 ?? 'n/a') + ')');
}}));
await writeFile('production-verification.json',JSON.stringify(result,null,2)+'\n');
const msg = [
  '### GewinnRadar – externer Production-Dateivergleich',
  '- Ergebnis: **' + result.status + '**',
  '- Vergleichs-Commit: ' + (result.github_sha || 'lokaler Checkout'),
  '- Vergleichsart: ' + result.baseline,
  '- URL: ' + url,
  '- Lokale SHA-256: ' + result.local_sha256,
  '- Öffentliche SHA-256: ' + (result.remote_sha256 || 'nicht ermittelbar'),
  '- HTTP: ' + (result.http_status ?? 'nicht erreichbar'),
  '- Begründung: ' + result.reason,
  '- Zeitpunkt: ' + result.verified_at,
  '- Versuche: ' + result.attempts.length + ' (maximal 6)',
  '',
  'Nur MATCH bestätigt eine identische Production-Datei. UNVERIFIED ist **keine** Deployment-Bestätigung.'
].join('\n');
console.log(msg);
if(process.env.GITHUB_STEP_SUMMARY) {
  const {appendFile}=await import('node:fs/promises');
  await appendFile(process.env.GITHUB_STEP_SUMMARY,msg+'\n');
}
if(result.status==='MISMATCH')process.exitCode=2;
else if(result.status==='UNVERIFIED')process.exitCode=3;
