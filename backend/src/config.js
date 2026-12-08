import 'dotenv/config';

const env = process.env;

/**
 * Kumpulan API key untuk satu layanan. Di .env boleh isi banyak key dipisah koma:
 *   GROQ_API_KEY=gsk_aaa,gsk_bbb,gsk_ccc
 * Key dipakai bergiliran (round-robin). Key yang kena limit (429) diistirahatkan sementara,
 * key yang ditolak (401/403) dinonaktifkan sampai server di-restart.
 */
export class KeyPool {
  constructor(name, raw) {
    this.name = name;
    this.keys = String(raw || '').split(/[,\s]+/).map((k) => k.trim()).filter(Boolean)
      .map((value) => ({ value, coolUntil: 0, dead: false, uses: 0, fails: 0 }));
    this.cursor = 0;
  }
  get size() { return this.keys.length; }
  get available() { return this.keys.filter((k) => !k.dead).length; }
  /** Urutan key yang dicoba untuk satu request: yang siap dulu (mulai dari giliran berikutnya), lalu yang sedang istirahat. */
  order() {
    const n = this.keys.length;
    if (!n) return [];
    const start = this.cursor++ % n;
    const rotated = [...this.keys.slice(start), ...this.keys.slice(0, start)].filter((k) => !k.dead);
    const now = Date.now();
    return [...rotated.filter((k) => k.coolUntil <= now), ...rotated.filter((k) => k.coolUntil > now)];
  }
  report(key, status) {
    key.uses++;
    if (status === 429) { key.fails++; key.coolUntil = Date.now() + 60_000; }
    else if (status === 401 || status === 403) { key.fails++; key.dead = true; console.warn(`[key] ${this.name}: key …${key.value.slice(-4)} ditolak (${status}), dinonaktifkan`); }
  }
  stats() {
    const now = Date.now();
    return { total: this.size, active: this.keys.filter((k) => !k.dead && k.coolUntil <= now).length, cooling: this.keys.filter((k) => !k.dead && k.coolUntil > now).length, rejected: this.keys.filter((k) => k.dead).length };
  }
}

// Provider LLM gratis yang kompatibel format OpenAI. Urutan = prioritas fallback.
const PROVIDER_DEFS = [
  { name: 'groq', env: 'GROQ_API_KEY', baseURL: 'https://api.groq.com/openai/v1',
    model: env.GROQ_MODEL || 'openai/gpt-oss-120b' },
  // Same Groq key, smaller model: Groq counts rate limits per model, so this keeps agents working when the big one is busy
  { name: 'groq-fast', env: 'GROQ_API_KEY', baseURL: 'https://api.groq.com/openai/v1',
    model: env.GROQ_FAST_MODEL || 'openai/gpt-oss-20b' },
  { name: 'gemini', env: 'GEMINI_API_KEY', baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: env.GEMINI_MODEL || 'gemini-3.5-flash-lite' },
  { name: 'cerebras', env: 'CEREBRAS_API_KEY', baseURL: 'https://api.cerebras.ai/v1',
    model: env.CEREBRAS_MODEL || 'llama-3.3-70b' },
  { name: 'mistral', env: 'MISTRAL_API_KEY', baseURL: 'https://api.mistral.ai/v1',
    model: env.MISTRAL_MODEL || 'mistral-small-latest' },
  { name: 'sambanova', env: 'SAMBANOVA_API_KEY', baseURL: 'https://api.sambanova.ai/v1',
    model: env.SAMBANOVA_MODEL || 'Meta-Llama-3.3-70B-Instruct' },
  { name: 'github', env: 'GITHUB_MODELS_TOKEN', baseURL: 'https://models.github.ai/inference',
    model: env.GITHUB_MODEL || 'openai/gpt-4.1-mini' },
  { name: 'openrouter', env: 'OPENROUTER_API_KEY', baseURL: 'https://openrouter.ai/api/v1',
    model: env.OPENROUTER_MODEL || 'nvidia/nemotron-3-ultra-550b-a55b:free' },
];

const providers = PROVIDER_DEFS
  .map((p) => ({ ...p, pool: new KeyPool(p.name, env[p.env]) }))
  .filter((p) => p.pool.size > 0);

export const config = {
  port: Number(env.PORT || 4100),
  corsOrigin: env.CORS_ORIGIN || '*',
  appName: env.APP_NAME || 'Rotan',
  // Public address of the site (e.g. https://rotanagents.com) — used for link previews, canonical URLs and the sitemap.
  // Empty = taken from each request (works on localhost and any host).
  publicUrl: (env.PUBLIC_URL || '').replace(/\/+$/, ''),
  providers,
  providerDefs: PROVIDER_DEFS,
  tavily: new KeyPool('tavily', env.TAVILY_API_KEY),
  jina: new KeyPool('jina', env.JINA_API_KEY),
  opentripmap: new KeyPool('opentripmap', env.OPENTRIPMAP_API_KEY),
  rateLimitPerMin: Number(env.RATE_LIMIT_PER_MIN || 30),
  maxToolRounds: Number(env.MAX_TOOL_ROUNDS || 5),
  maxHistory: 30,
  maxMessageChars: 60_000,
};

if (!providers.length) {
  console.warn('[config] PERINGATAN: belum ada API key LLM. Isi minimal GROQ_API_KEY di file .env');
}
