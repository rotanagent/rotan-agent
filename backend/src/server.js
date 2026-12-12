import express from 'express';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import agentsRouter from './routes/agents.js';
import toolsRouter from './routes/tools.js';
import marketRouter from './routes/market.js';
import { toolNames } from './tools/index.js';
import { chatOnce } from './lib/llm.js';

const app = express();

app.set('trust proxy', 1); // agar rate limit membaca IP asli di balik proxy (Render/Railway/Nginx)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      'img-src': ["'self'", 'data:', 'blob:', 'https:'], // ikon koin trending (CoinGecko)
    },
  },
}));
app.use(cors({ origin: config.corsOrigin === '*' ? '*' : config.corsOrigin.split(',').map((s) => s.trim()) }));
app.use(express.json({ limit: '1mb' }));

// Real check that the agents can answer: one tiny AI call, cached for 10 minutes
// (shared by every visitor, so it costs at most ~6 calls an hour).
const PROBE_TTL = 10 * 60_000;
let probe = { ok: false, at: 0, provider: null };
let probing = null;
function checkAgents() {
  if (Date.now() - probe.at < PROBE_TTL) return Promise.resolve(probe);
  probing ||= chatOnce({ messages: [{ role: 'user', content: 'Reply with: OK' }], maxTokens: 40, temperature: 0, reasoning: 'low', signal: AbortSignal.timeout(20_000) })
    .then((r) => ({ ok: true, at: Date.now(), provider: r.provider }))
    .catch(() => ({ ok: false, at: Date.now(), provider: null }))
    .then((r) => { probe = r; probing = null; return r; });
  return probing;
}

app.get('/api/health', async (_req, res) => {
  const agents = config.providers.length ? await checkAgents() : { ok: false, at: Date.now(), provider: null };
  res.json({
    status: 'ok',
    app: config.appName,
    // Last real test of the AI (not just "a key exists")
    agentsCheck: { ok: agents.ok, checkedAt: new Date(agents.at).toISOString(), answeredBy: agents.provider },
    // Hanya jumlah key yang ditampilkan — nilai key tidak pernah dikirim ke luar
    providers: config.providers.map((p) => ({ name: p.name, model: p.model, keys: p.pool.stats() })),
    services: { tavily: config.tavily.stats(), jina: config.jina.stats() },
    features: {
      agents: config.providers.length > 0,
      webSearch: [config.tavily.size && 'tavily', config.jina.size && 'jina', 'wikipedia'].filter(Boolean).join(' → '),
      tools: toolNames,
    },
  });
});

// Data pasar: limit lebih longgar (dashboard me-refresh harga berkala, data di-cache)
app.use('/api/market', rateLimit({
  windowMs: 60_000,
  limit: config.rateLimitPerMin * 4,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many market data requests. Please wait a moment.' },
}), marketRouter);

app.use('/api', rateLimit({
  windowMs: 60_000,
  limit: config.rateLimitPerMin,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment.' },
}));

app.use('/api/agents', agentsRouter);
app.use('/api/tools', toolsRouter);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found' }));

// Library chart (TradingView Lightweight Charts, open source) disajikan sendiri agar lolos CSP
app.get('/vendor/lightweight-charts.js', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=604800');
  res.sendFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '../node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.js'));
});

// Map library for Atlas (Leaflet, open source), also served locally
for (const file of ['leaflet.js', 'leaflet.css']) {
  app.get(`/vendor/${file}`, (_req, res) => {
    res.set('Cache-Control', 'public, max-age=604800');
    res.sendFile(path.join(path.dirname(fileURLToPath(import.meta.url)), `../node_modules/leaflet/dist/${file}`));
  });
}

// Frontend (landing page & app) disajikan dari folder ../frontend
const FRONTEND = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../frontend');
const PAGES = ['/', '/agents.html', '/investor.html', '/about.html', '/privacy.html'];
const origin = (req) => config.publicUrl || `${req.protocol}://${req.get('host')}`;

// Browsers ask for /favicon.ico on their own — serve the PNG logo
app.get('/favicon.ico', (req, res) => res.sendFile(path.join(FRONTEND, 'favicon.png')));

// Search engines: robots.txt + sitemap.xml with this site's real address
app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${origin(req)}/sitemap.xml
`);
});
// lastmod = when the page file really changed (left out if that date looks unreliable)
const pageFile = (p) => path.join(FRONTEND, p === '/' ? 'index.html' : p.slice(1));
async function lastMod(p) {
  const t = await fs.stat(pageFile(p)).then((s) => s.mtime).catch(() => null);
  return t && t.getFullYear() >= 2025 && t <= new Date() ? t.toISOString().slice(0, 10) : null;
}
app.get('/sitemap.xml', async (req, res) => {
  const o = origin(req);
  const rows = await Promise.all(PAGES.map(async (p) => {
    const d = await lastMod(p);
    return `  <url><loc>${o}${p}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`;
  }));
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rows.join('\n')}
</urlset>
`);
});

// HTML pages: fill in the site address for link previews (og:image needs a full URL)
const htmlCache = new Map();
app.get(['/', '/:page.html', '/:page'], async (req, res, next) => {
  const name = req.params.page ? req.params.page : 'index';
  if (!/^[a-z0-9-]+$/i.test(name)) return next();
  const file = path.join(FRONTEND, `${name}.html`);
  try {
    let html = htmlCache.get(file);
    if (!html) { html = await fs.readFile(file, 'utf8'); if (process.env.NODE_ENV === 'production') htmlCache.set(file, html); }
    res.type('html').set('Cache-Control', 'no-cache').send(html.replaceAll('__ORIGIN__', origin(req)));
  } catch { next(); }
});
app.use(express.static(FRONTEND, { extensions: ['html'] }));

// Anything else: a friendly 404 page (JSON for API calls was handled above)
app.use((req, res, next) => {
  if (req.method !== 'GET' || !req.accepts('html')) return next();
  res.status(404).sendFile(path.join(FRONTEND, '404.html'));
});

// Error handler (Express 5 otomatis meneruskan error dari handler async)
app.use((err, _req, res, _next) => {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  if (status >= 500) console.error('[error]', err);
  res.status(status).json({ error: status >= 500 && !err.status ? 'Server error' : err.message });
});

app.listen(config.port, () => {
  console.log(`${config.appName} backend jalan di http://localhost:${config.port}`);
  console.log(`Provider AI aktif: ${config.providers.map((p) => `${p.name} (${p.pool.size} key)`).join(', ') || '(belum ada)'}`);
});
