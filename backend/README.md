# Rotan — Backend

Backend Node.js + Express untuk **Rotan Agents**: kapten Rotan + 6 agen AI (Sage riset web, Vera cek fakta,
Sterling analis pasar, Lyra penulis, Clara tutor, Atlas travel planner) dan dashboard pasar modal (Rotan Markets).
Semua pakai API **gratis**.

## Jalankan
```bash
npm install
cp .env.example .env   # isi minimal GROQ_API_KEY
npm run dev            # http://localhost:4100  (landing page + API)
```

## API key yang dibutuhkan
| Key | Wajib? | Untuk | Daftar |
|---|---|---|---|
| GROQ_API_KEY | **Wajib (min. 1 AI)** | Chat | https://console.groq.com/keys |
| GEMINI_API_KEY | Disarankan | Chat, kuota besar | https://aistudio.google.com/apikey |
| CEREBRAS_API_KEY | Disarankan | Chat (cepat) | https://cloud.cerebras.ai |
| MISTRAL_API_KEY | Opsional | Chat (plan Experiment) | https://console.mistral.ai/api-keys |
| SAMBANOVA_API_KEY | Opsional | Chat | https://cloud.sambanova.ai/apis |
| GITHUB_MODELS_TOKEN | Opsional | Chat (PAT izin Models: read) | https://github.com/settings/personal-access-tokens |
| OPENROUTER_API_KEY | Opsional | Chat (model `:free`) | https://openrouter.ai/keys |
| TAVILY_API_KEY | Disarankan | Web search (1000/bln per akun) | https://app.tavily.com |
| JINA_API_KEY | Opsional | Web search + baca link (tanpa key: DuckDuckGo) | https://jina.ai/api-dashboard |
| OPENTRIPMAP_API_KEY | Opsional | Atlas: tempat wisata ber-rating + restoran (tanpa key: Wikipedia) | https://dev.opentripmap.org/product |
| POLLINATIONS_API_KEY | Opsional | Bikin ulang gambar karakter (`node scripts/gen-portraits.mjs`) | https://enter.pollinations.ai |

**Banyak key per layanan:** isi dipisah koma (`GROQ_API_KEY=key1,key2,key3`). Server memakai bergiliran,
key yang kena limit diistirahatkan 60 detik, key yang ditolak dinonaktifkan. Cek semua key: `npm run cek-key`.

Tanpa key (sudah otomatis): DuckDuckGo (web search), Open-Meteo (cuaca & geocoding), open.er-api (kurs), Wikipedia,
Jina Reader (baca URL), Yahoo Finance (pasar), Google News (berita), OpenStreetMap (peta Atlas).

## Endpoint
| Method | Path | Body | Keterangan |
|---|---|---|---|
| GET | /api/health | – | Status & fitur aktif |
| POST | /api/agents/:id | `{text, option, previous?}` | Agen: `ronan`, `sage`, `vera`, `sterling`, `lyra`, `clara`, `atlas`. SSE: `step`, `assigned`, `sources`, `charts`, `places`, `token`, `done`, `error` |
| GET | /api/tools | – | Daftar tool |
| POST | /api/tools/:name | args JSON | Panggil tool langsung (widget) |

### Pasar modal (tanpa API key — Yahoo Finance, alternative.me, CoinGecko, Google News)
| Method | Path | Keterangan |
|---|---|---|
| GET | /api/market/overview | Ringkasan BEI, indeks global, komoditas, forex, kripto |
| GET | /api/market/quote?symbols=BBCA,BTC,AAPL | Harga terkini (simbol dinormalisasi otomatis) |
| GET | /api/market/search?q=telkom | Cari ticker |
| GET | /api/market/chart/:symbol?range=1y&interval=1d | Candle + deret indikator + analisis teknikal |
| GET | /api/market/scanner?list=idx\|us\|crypto | Scanner sinyal (cache 15 menit) |
| GET | /api/market/news?q=BBCA | Berita 14 hari |
| GET | /api/market/sentiment | Fear & Greed kripto + koin trending |
| POST | /api/market/backtest/dca | `{symbol, amount, years}` simulasi nabung rutin |
| POST | /api/market/ai | `{symbol}` narasi analisis AI (butuh key LLM) |

Halaman: landing `http://localhost:4100` · agents `http://localhost:4100/agents.html` · markets `http://localhost:4100/investor.html`


## Contoh
```bash
curl -N -X POST localhost:4100/api/agents/vera -H "Content-Type: application/json" \
  -d '{"text":"Minum air lemon hangat tiap pagi bisa menyembuhkan kanker"}'
```

## Deploy publik (gratis)
Render / Railway / Koyeb: build `npm install`, start `npm start`, isi env vars di dashboard.
Set `CORS_ORIGIN` ke domain frontend. Rate limit default 30 req/menit per IP.
