/**
 * Anime & manga data for Nova (anime guide) — AniList GraphQL API (free, no key).
 * Adult titles and ecchi are always excluded.
 */
const API = 'https://graphql.anilist.co';

export const GENRES = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Horror', 'Mahou Shoujo', 'Mecha', 'Music', 'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller'];
const SAFE = 'isAdult: false, genre_not_in: ["Hentai", "Ecchi"]';

const FIELDS = `id title { romaji english } averageScore popularity episodes chapters volumes seasonYear startDate { year }
  format status genres coverImage { extraLarge large color } trailer { id site } siteUrl
  nextAiringEpisode { episode airingAt } externalLinks { site url type }
  studios(isMain: true) { nodes { name } } description(asHtml: false)`;

async function gql(query, variables = {}) {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(`AniList: ${json.errors[0].message}`);
  return json.data;
}

const cleanText = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/\(Source:[^)]*\)/gi, '').replace(/\s+/g, ' ').trim();

/** Turn an AniList media object into a compact card. */
export function toCard(m) {
  const streaming = (m.externalLinks || []).filter((l) => l.type === 'STREAMING').slice(0, 4).map((l) => ({ site: l.site, url: l.url }));
  return {
    id: m.id,
    title: m.title?.english || m.title?.romaji,
    romaji: m.title?.romaji,
    image: m.coverImage?.extraLarge || m.coverImage?.large,
    color: m.coverImage?.color || null,
    score: m.averageScore ?? null,
    popularity: m.popularity ?? null,
    episodes: m.episodes ?? null,
    chapters: m.chapters ?? null,
    year: m.seasonYear || m.startDate?.year || null,
    format: m.format,
    status: m.status,
    genres: (m.genres || []).slice(0, 3),
    studio: m.studios?.nodes?.[0]?.name || null,
    trailer: m.trailer?.site === 'youtube' && m.trailer.id ? `https://www.youtube.com/watch?v=${m.trailer.id}` : null,
    streaming,
    next: m.nextAiringEpisode ? { episode: m.nextAiringEpisode.episode, at: m.nextAiringEpisode.airingAt } : null,
    url: m.siteUrl,
    about: cleanText(m.description).slice(0, 600),
  };
}

/** Best match for a title, with community recommendations ("if you liked X"). */
export async function similarTo(title, type = 'ANIME', n = 8) {
  const d = await gql(`query ($s: String, $t: MediaType) { Page(perPage: 1) { media(search: $s, type: $t, sort: SEARCH_MATCH, ${SAFE}) {
    ${FIELDS} recommendations(perPage: 14, sort: RATING_DESC) { nodes { mediaRecommendation { ${FIELDS} isAdult } } } } } }`, { s: title, t: type });
  const base = d.Page.media[0];
  if (!base) return { base: null, items: [] };
  const recs = (base.recommendations?.nodes || []).map((x) => x.mediaRecommendation)
    .filter((m) => m && !m.isAdult && !(m.genres || []).some((g) => g === 'Ecchi' || g === 'Hentai'));
  return { base: toCard(base), items: recs.slice(0, n).map(toCard) };
}

/** Look titles up by name. */
export async function search(title, type = 'ANIME', n = 3) {
  const d = await gql(`query ($s: String, $t: MediaType, $n: Int) { Page(perPage: $n) { media(search: $s, type: $t, sort: SEARCH_MATCH, ${SAFE}) { ${FIELDS} } } }`, { s: title, t: type, n });
  return d.Page.media.map(toCard);
}

export function currentSeason(date = new Date()) {
  const m = date.getUTCMonth();
  return { season: ['WINTER', 'WINTER', 'WINTER', 'SPRING', 'SPRING', 'SPRING', 'SUMMER', 'SUMMER', 'SUMMER', 'FALL', 'FALL', 'FALL'][m], year: date.getUTCFullYear() };
}

/** What is airing this season, most popular first. */
export async function thisSeason(n = 10, genres = []) {
  const { season, year } = currentSeason();
  const d = await gql(`query ($se: MediaSeason, $y: Int, $n: Int, $g: [String]) { Page(perPage: $n) { media(type: ANIME, season: $se, seasonYear: $y, genre_in: $g, sort: POPULARITY_DESC, ${SAFE}) { ${FIELDS} } } }`,
    { se: season, y: year, n, g: genres.length ? genres : undefined });
  return { season, year, items: d.Page.media.map(toCard) };
}

/** Trending right now. */
export async function trending(type = 'ANIME', n = 10) {
  const d = await gql(`query ($t: MediaType, $n: Int) { Page(perPage: $n) { media(type: $t, sort: TRENDING_DESC, ${SAFE}) { ${FIELDS} } } }`, { t: type, n: Math.min(50, n * 2) });
  return d.Page.media.map(toCard).slice(0, n);
}

/** Highest rated, optionally by genre (only well-known titles, so scores are meaningful).
 *  Entries that have a PREQUEL are skipped — "Season 4" is a poor place to start. */
export async function topRated(type = 'ANIME', genres = [], n = 10) {
  const d = await gql(`query ($t: MediaType, $n: Int, $g: [String]) { Page(perPage: $n) { media(type: $t, genre_in: $g, sort: SCORE_DESC, popularity_greater: 15000, ${SAFE}) {
    ${FIELDS} relations { edges { relationType } } } } }`, { t: type, n: 50, g: genres.length ? genres : undefined });
  return d.Page.media.filter((m) => !(m.relations?.edges || []).some((e) => e.relationType === 'PREQUEL')).map(toCard).slice(0, n);
}
