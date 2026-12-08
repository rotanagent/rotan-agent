// Rotan agent portraits via Pollinations with API key (no watermark). Key read from backend/.env.
// Usage (from backend/): node scripts/gen-portraits.mjs <outDir> [sage vera sterling lyra clara]
// Writes <id>_a.jpg and <id>_b.jpg; review them, then copy the best one to frontend/agents/<id>.jpg
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const key = fs.readFileSync(path.join(here, '../.env'), 'utf8').match(/^POLLINATIONS_API_KEY=(.+)$/m)?.[1]?.trim();
if (!key) throw new Error('POLLINATIONS_API_KEY missing');
const out = process.argv[2];
const only = process.argv.slice(3);
const STYLE = 'anime dark fantasy illustration, upper body portrait, fully clothed modest outfit, adult facial features, dramatic cinematic lighting, highly detailed, sharp focus, pure black background, centered, no text, no watermark';
const PROMPTS = {
  sage: 'original adult woman in her late twenties, scholar, short dark bob hair, round glasses, calm smart expression, high-collar hooded navy cloak, holding a glowing violet spellbook, floating magic runes, glowing violet light',
  vera: 'original adult woman in her late twenties, detective, long white hair in a high ponytail, sharp red eyes, long dark hooded coat buttoned up to the collar, armored gloves, holding a glowing ice-blue magnifying lens, glowing ice-blue light',
  sterling: 'original adult man in his late twenties, market analyst, spiky silver hair, confident smirk, armored hooded jacket, glowing cyan holographic stock chart crystals floating around him, glowing cyan light',
  lyra: 'original adult woman in her late twenties, writer, long lavender hair, gentle smile, elegant high-collar long robe, holding a glowing quill, swirling pages of light, glowing violet light',
  clara: 'original adult woman in her late twenties, university professor and mage, red hair in two low ponytails, star hairpin, cheerful smile, long academy robe with high collar, holding a glowing staff topped with a star, glowing crimson light',
};
const ids = only.length ? only : Object.keys(PROMPTS);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
for (const id of ids) {
  for (const [tag, seed] of [['a', 101], ['b', 202]]) {
    const url = `https://gen.pollinations.ai/image/${encodeURIComponent(`${PROMPTS[id]}, ${STYLE}`)}?width=768&height=888&seed=${seed + n}&model=flux&nologo=true`;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(180_000) });
        if (res.ok && (res.headers.get('content-type') || '').startsWith('image/')) {
          fs.writeFileSync(`${out}/${id}_${tag}.jpg`, Buffer.from(await res.arrayBuffer()));
          console.log(`${id}_${tag}: ok`);
          break;
        }
        console.log(`${id}_${tag}: HTTP ${res.status} ${(await res.text()).slice(0, 120)}`);
      } catch (e) { console.log(`${id}_${tag}: ${e.message}`); }
      await wait(8000);
    }
    await wait(2000);
  }
  n++;
}
