// Signal « Web Push » sans contenu, signé avec la clé créée par l'appli. Aucune dépendance. N'affiche jamais la clé ni l'adresse.
import { createPrivateKey, sign } from 'node:crypto';

const b64 = x => Buffer.from(x).toString('base64url');
const DAY = 1440, AHEAD = 60, LATE = 240; // minutes : on attend jusqu'à 1 h, on rattrape jusqu'à 4 h de retard

export function read(raw) {
  if (!raw) return null;
  let k; try { k = JSON.parse(raw); } catch { throw new Error('Le secret STICKY_PUSH est abîmé : recopie la clé depuis Sticky.'); }
  if (!/^https:\/\//.test(k.endpoint || '') || !k.jwk || !k.pub || !Array.isArray(k.hours)) throw new Error('Le secret STICKY_PUSH est incomplet : recopie la clé depuis Sticky.');
  return k;
}
// quel rappel envoyer maintenant ? { cle, attendre (secondes) } ou null
export function when(k, now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: k.tz || 'Europe/Zurich', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(now).map(x => [x.type, x.value]));
  const cur = +p.hour * 60 + +p.minute, due = k.hours.map(h => { const [a, b] = h.split(':').map(Number); return { h, m: a * 60 + b }; });
  const hit = due.filter(d => d.m <= cur && cur - d.m <= LATE).pop(), next = due.find(d => d.m > cur && d.m - cur <= AHEAD);
  const key = d => `signal-${p.year}-${p.month}-${p.day}-${d.h.replace(':', 'h')}`;
  // un rappel proche passe avant un rattrapage : une seule notification utile
  if (next) return { cle: key(next), attendre: (next.m - cur) * 60 - +p.second };
  return hit ? { cle: key(hit), attendre: 0 } : null;
}
export async function send(k, now = Date.now()) {
  const head = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + b64(JSON.stringify({ aud: new URL(k.endpoint).origin, exp: Math.floor(now / 1000) + 3600, sub: 'mailto:sticky@example.com' }));
  const sig = sign('sha256', Buffer.from(head), { key: createPrivateKey({ key: k.jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' });
  const r = await fetch(k.endpoint, { method: 'POST', headers: { TTL: '14400', Urgency: 'high', Topic: 'taches', Authorization: `vapid t=${head}.${b64(sig)}, k=${k.pub}` } });
  if (r.status === 404 || r.status === 410) throw new Error('Le téléphone n\'est plus abonné : recopie la clé depuis Sticky.');
  if (!r.ok) throw new Error('Signal refusé, code ' + r.status);
}
const [, me, cmd, wait] = process.argv;
if (me && import.meta.url.endsWith('/signal.mjs') && me.endsWith('signal.mjs')) {
  try {
    const k = read(process.env.STICKY_PUSH);
    if (cmd === 'quand') {
      if (!k) console.error('Pas encore de secret STICKY_PUSH : rien à envoyer.');
      const w = !k ? null : process.env.MAINTENANT === 'true' ? { cle: 'essai-' + Date.now(), attendre: 0 } : when(k);
      if (w) console.log(`cle=${w.cle}\nattendre=${w.attendre}`);
    } else if (cmd === 'envoyer') {
      await new Promise(r => setTimeout(r, Math.max(0, Math.min(3600, +wait || 0)) * 1000));
      await send(k); console.log('Signal envoyé.');
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
