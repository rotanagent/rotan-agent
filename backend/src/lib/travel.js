/**
 * Travel data for Atlas (trip planner).
 * - Geocoding: Open-Meteo (free, no key)
 * - Places: OpenTripMap when OPENTRIPMAP_API_KEY is set (ratings, categories, restaurants);
 *           otherwise Wikipedia geosearch (free, no key) — notable sights near each area.
 */
import { config } from '../config.js';

const UA = { 'User-Agent': 'Rotan/1.0 (travel planner)' };
const TIMEOUT = 15_000;

async function getJSON(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} from ${new URL(url).host}`), { status: res.status });
  return res.json();
}

/**
 * Place name → coordinates, country and timezone.
 * With `near` (the main destination), picks the same-country match closest to it and rejects
 * look-alikes far away (so "Kuta" near Bali never becomes Kütahya in Turkey).
 */
export async function geocode(name, { near, countryCode, maxKm = 250 } = {}) {
  const code = near?.countryCode || countryCode;
  const cc = /^[A-Z]{2}$/i.test(code || '') ? `&countryCode=${code.toUpperCase()}` : '';
  const d = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?count=10&language=en${cc}&name=${encodeURIComponent(name)}`);
  const list = (d.results || []).map((r) => ({
    name: r.name, lat: r.latitude, lon: r.longitude, country: r.country, countryCode: r.country_code,
    region: r.admin1, timezone: r.timezone, population: r.population, feature: r.feature_code,
  }));
  if (!list.length) return null;
  if (!near) return list[0];
  const best = list.map((g) => ({ g, km: dist(near, g) })).sort((a, b) => a.km - b.km)[0];
  return best.km <= maxKm ? best.g : null;
}

const dist = (a, b) => {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/** Notable places near a point, from Wikipedia (with a short description). */
async function wikiNearby(pt, limit = 20) {
  const geo = await getJSON(`https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${pt.lat}|${pt.lon}&gsradius=10000&gslimit=${limit}&format=json`);
  const hits = geo.query?.geosearch || [];
  if (!hits.length) return [];
  const ids = hits.map((h) => h.pageid).join('|');
  const info = await getJSON(`https://en.wikipedia.org/w/api.php?action=query&pageids=${ids}&prop=extracts|description&exintro=1&explaintext=1&exsentences=2&format=json`).catch(() => ({}));
  const pages = info.query?.pages || {};
  // Wikipedia also lists things that are not places to visit (districts, events, schools…)
  const NOT_A_SIGHT = /\b(massacres?|attacks?|bombings?|shootings?|battles?|sieges?|wars?|disasters?|earthquakes?|tsunamis?|crash(es)?|accidents?|incidents?|riots?|elections?|electoral|constituenc(y|ies)|districts?|subdistricts?|regenc(y|ies)|municipalit(y|ies)|villages?|neighbou?rhoods?|wards?|administrative|census|universit(y|ies)|colleges?|schools?|academ(y|ies)|hospitals?|compan(y|ies)|corporations?|airlines?|banks?|prisons?|cemeter(y|ies)|toll road|highway|motorway|expressway|interchange|football club|radio station|newspapers?|politicians?|footballers?)\b/i;
  return hits.map((h) => {
    const p = pages[h.pageid] || {};
    if (NOT_A_SIGHT.test(`${h.title} ${p.description || ''}`)) return null;
    return {
      name: h.title, lat: h.lat, lon: h.lon, kind: p.description || '',
      about: (p.extract || '').slice(0, 260), source: 'wikipedia',
      url: `https://en.wikipedia.org/?curid=${h.pageid}`,
    };
  }).filter(Boolean);
}

/** Rated sights and restaurants near a point, from OpenTripMap (needs a free API key). */
async function otmNearby(pt, key) {
  const base = `https://api.opentripmap.com/0.1/en/places/radius?radius=9000&lon=${pt.lon}&lat=${pt.lat}&format=json&apikey=${encodeURIComponent(key)}`;
  const [sights, foods] = await Promise.all([
    getJSON(`${base}&kinds=interesting_places&rate=2&limit=30`),
    getJSON(`${base}&kinds=foods&rate=1&limit=8`).catch(() => []),
  ]);
  const map = (x, food) => ({
    name: x.name, lat: x.point?.lat, lon: x.point?.lon, rate: x.rate,
    kind: food ? 'restaurant / food' : String(x.kinds || '').split(',').slice(0, 3).join(', ').replace(/_/g, ' '),
    about: '', source: 'opentripmap', food,
  });
  return [...(sights || []).filter((x) => x.name).map((x) => map(x, false)), ...(foods || []).filter((x) => x.name).map((x) => map(x, true))];
}

/** Collect places around one or more areas of a destination; dedupe and keep the most relevant. */
export async function placesAround(areas, { max = 28 } = {}) {
  const key = config.opentripmap?.order()[0]?.value;
  const all = [];
  for (const pt of areas) {
    let list = [];
    if (key) {
      try {
        list = await otmNearby(pt, key);
        config.opentripmap.report(config.opentripmap.order()[0], 200);
      } catch (e) {
        if (e.status) config.opentripmap.report(config.opentripmap.order()[0], e.status);
      }
    }
    if (!list.length) {
      // Wikipedia sometimes throttles quick bursts: retry once after a short pause
      list = await wikiNearby(pt).catch(async () => { await new Promise((r) => setTimeout(r, 900)); return wikiNearby(pt).catch(() => []); });
    }
    for (const p of list) if (p.lat != null) all.push({ ...p, area: pt.name, km: Math.round(dist(pt, p) * 10) / 10 });
  }
  const seen = new Set();
  const out = [];
  for (const p of all.sort((a, b) => (b.rate || 0) - (a.rate || 0) || a.km - b.km)) {
    const k = p.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(p);
    if (out.length >= max) break;
  }
  return { places: out, provider: key ? 'opentripmap' : 'wikipedia' };
}

export const mapLink = (p) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;
