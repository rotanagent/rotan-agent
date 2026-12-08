// Cek semua API key di .env: valid, kena limit, atau ditolak.
// Jalankan: npm run cek-key
// Key tidak pernah dicetak utuh — hanya 4 karakter terakhir.
import { config } from '../src/config.js';

const C = { ok: '\x1b[32m', bad: '\x1b[31m', warn: '\x1b[33m', dim: '\x1b[2m', b: '\x1b[1m', x: '\x1b[0m' };
const mask = (k) => `…${k.slice(-4)}`;
const timeout = () => AbortSignal.timeout(25_000);

function verdict(status, body = '') {
  if (status >= 200 && status < 300) return [C.ok, 'OK'];
  if (status === 429) return [C.warn, 'LIMIT (key valid, kuota sedang penuh)'];
  if (status === 401 || status === 403) return [C.bad, 'DITOLAK — key salah / belum aktif'];
  if (status === 404) return [C.warn, `MODEL TIDAK ADA — cek nama model di .env (${body.slice(0, 90)})`];
  return [C.warn, `HTTP ${status} ${body.slice(0, 100)}`];
}

async function testLLM(p, key) {
  const res = await fetch(`${p.baseURL}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: p.model, messages: [{ role: 'user', content: 'Balas satu kata: siap' }], max_tokens: 10 }),
    signal: timeout(),
  });
  const text = await res.text();
  let reply = '';
  try { reply = JSON.parse(text).choices?.[0]?.message?.content?.trim() ?? ''; } catch { /* bukan JSON */ }
  return { status: res.status, body: text, extra: reply ? `"${reply.slice(0, 30)}"` : '' };
}

async function testTavily(key) {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ api_key: key, query: 'IHSG hari ini', max_results: 1 }),
    signal: timeout(),
  });
  return { status: res.status === 432 || res.status === 433 ? 429 : res.status, body: await res.text() };
}

async function testJina(key) {
  const res = await fetch('https://s.jina.ai/?q=IHSG', { headers: { Accept: 'application/json', Authorization: `Bearer ${key}`, 'X-Respond-With': 'no-content' }, signal: timeout() });
  return { status: res.status, body: await res.text() };
}

async function testOpenTripMap(key) {
  const res = await fetch(`https://api.opentripmap.com/0.1/en/places/geoname?name=Paris&apikey=${encodeURIComponent(key)}`, { signal: timeout() });
  return { status: res.status, body: await res.text() };
}

async function run(label, keys, fn) {
  if (!keys.length) { console.log(`${C.dim}  ○ ${label.padEnd(12)} (kosong)${C.x}`); return { ok: 0, total: 0 }; }
  let ok = 0;
  for (const k of keys) {
    let r;
    try { r = await fn(k); } catch (e) { r = { status: 0, body: e.message }; }
    const [color, msg] = r.status === 0 ? [C.bad, `GAGAL KONEKSI: ${r.body}`] : verdict(r.status, r.body);
    if (r.status >= 200 && r.status < 300) ok++;
    console.log(`  ${color}●${C.x} ${label.padEnd(12)} ${mask(k).padEnd(7)} ${color}${msg}${C.x} ${C.dim}${r.extra || ''}${C.x}`);
  }
  return { ok, total: keys.length };
}

const keysOf = (pool) => pool.keys.map((k) => k.value);

console.log(`\n${C.b}SIMAKSI — Cek API key${C.x}\n`);
console.log(`${C.b}Otak AI${C.x}`);
let aiOk = 0;
for (const def of config.providerDefs) {
  const p = config.providers.find((x) => x.name === def.name);
  const r = await run(def.name, p ? keysOf(p.pool) : [], (k) => testLLM(def, k));
  aiOk += r.ok;
}
console.log(`\n${C.b}Web search${C.x}`);
const tv = await run('tavily', keysOf(config.tavily), testTavily);
const jn = await run('jina', keysOf(config.jina), testJina);

console.log(`
${C.b}Atlas (travel)${C.x}`);
const otm = await run('opentripmap', keysOf(config.opentripmap), testOpenTripMap);

console.log(`\n${C.b}Ringkasan fitur${C.x}`);
const line = (on, name, note) => console.log(`  ${on ? `${C.ok}✔` : `${C.bad}✘`}${C.x} ${name.padEnd(28)} ${C.dim}${note}${C.x}`);
line(aiOk > 0, 'Rotan Agents (7 agen)', aiOk ? `${aiOk} key AI aktif` : 'isi minimal GROQ_API_KEY');
line(aiOk > 0, 'Analisis AI di Markets', '');
line(true, 'Web search real-time', tv.ok + jn.ok ? 'tavily/jina aktif' : 'DuckDuckGo (gratis, tanpa key) — Tavily/Jina opsional');
line(true, 'Atlas — travel planner', otm.ok ? 'OpenTripMap aktif (tempat ber-rating + restoran)' : 'jalan pakai Wikipedia; isi OPENTRIPMAP_API_KEY biar lebih lengkap');
line(true, 'Rotan Markets', 'Yahoo Finance dkk — tanpa key');
line(true, 'Cuaca, kurs, kalkulator', 'tanpa key');
console.log('');
