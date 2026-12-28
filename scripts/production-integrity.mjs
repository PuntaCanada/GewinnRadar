// Read-only production integrity checks with bounded deployment grace period.
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export const RETRY_DELAYS_MS = Object.freeze([10000, 20000, 30000, 30000, 30000]);

export async function verifyProduction({local, url, request = globalThis.fetch,
  wait = sleep, delays = RETRY_DELAYS_MS, onAttempt = () => {}}) {
  const started_at = new Date().toISOString();
  const attempts = [];
  for (let i = 0; i <= delays.length; i++) {
    if (i > 0) await wait(delays[i - 1]);
    const result = {
      verified_at: new Date().toISOString(),
      remote_sha256: null, remote_bytes: null, http_status: null,
      status: 'UNVERIFIED', reason: 'Anfrage wurde nicht abgeschlossen'
    };
    try {
      const response = await request(url, {
        signal: AbortSignal.timeout(15000),
        headers: {'Accept':'application/json', 'Cache-Control':'no-cache'},
        redirect:'follow'
      });
      result.http_status = response.status;
      if(!response.ok) result.reason = 'HTTP ' + response.status + ' beim öffentlichen Dateiabruf';
      else {
        const remote = Buffer.from(await response.arrayBuffer());
        result.remote_sha256 = hash(remote);
        result.remote_bytes = remote.length;
        const json = JSON.parse(remote.toString('utf8'));
        if(!Array.isArray(json.active) || json.schema_version !== 1) {
          result.status = 'MISMATCH';
          result.reason = 'Die produktive Antwort ist kein gültiger redaktioneller Katalog';
        } else if(remote.equals(local)) {
          result.status = 'MATCH';
          result.reason = 'Unabhängig über HTTPS abgerufener Dateiinhalt ist bytegenau mit diesem GitHub-Checkout identisch';
        } else {
          result.status = 'MISMATCH';
          result.reason = 'Öffentlicher Dateiinhalt weicht von diesem GitHub-Checkout ab';
        }
      }
    } catch(error) {
      result.reason = 'HTTPS-Zugriff oder JSON-Verarbeitung fehlgeschlagen: ' + (error?.name || 'Fehler');
    }
    result.verified_at = new Date().toISOString();
    const attempt = {number: i + 1, ...result};
    attempts.push(attempt);
    onAttempt(attempt);
    if (result.status === 'MATCH' || i === delays.length) {
      return {...result, started_at, attempts};
    }
  }
}
