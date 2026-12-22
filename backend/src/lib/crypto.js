/**
 * Token data for Scout (token scout) — all free, no key:
 *   CoinGecko (find the real coin, market data, trending) · DexScreener (DEX pairs, liquidity, buys/sells)
 *   GoPlus (contract security, EVM + Solana) · RugCheck (Solana risk report).
 * Risk level is computed here from fixed rules — never by the AI.
 */
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; RotanAgent/1.0)', Accept: 'application/json' };
// Optional free CoinGecko Demo key raises the rate limit (sent only to api.coingecko.com)
const CG_KEY = (process.env.COINGECKO_API_KEY || '').trim();
async function getJSON(url, timeout = 20_000) {
  const headers = CG_KEY && url.startsWith('https://api.coingecko.com/') ? { ...UA, 'x-cg-demo-api-key': CG_KEY } : UA;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
  return res.json();
}
const cache = new Map();
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v;
  const v = await fn();
  cache.set(key, { t: Date.now(), v });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return v;
}
const num = (x) => (x === null || x === undefined || x === '' || Number.isNaN(Number(x)) ? null : Number(x));

// CoinGecko platform → DexScreener chain id + GoPlus chain id
const PLATFORMS = {
  solana: { dex: 'solana', gp: 'solana', name: 'Solana' },
  ethereum: { dex: 'ethereum', gp: '1', name: 'Ethereum' },
  'binance-smart-chain': { dex: 'bsc', gp: '56', name: 'BNB Chain' },
  base: { dex: 'base', gp: '8453', name: 'Base' },
  'arbitrum-one': { dex: 'arbitrum', gp: '42161', name: 'Arbitrum' },
  'polygon-pos': { dex: 'polygon', gp: '137', name: 'Polygon' },
  avalanche: { dex: 'avalanche', gp: '43114', name: 'Avalanche' },
  'optimistic-ethereum': { dex: 'optimism', gp: '10', name: 'Optimism' },
};
const DEX_TO = Object.fromEntries(Object.values(PLATFORMS).map((p) => [p.dex, p]));
const chainName = (dex) => DEX_TO[dex]?.name || (dex ? dex[0].toUpperCase() + dex.slice(1) : '');

// ---------- sources ----------
export const cgSearch = (q) => cached(`s:${q.toLowerCase()}`, 30 * 60_000, async () => (await getJSON(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(q)}`)).coins || []);
export const cgCoin = (id) => cached(`c:${id}`, 5 * 60_000, () => getJSON(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false`));
export const dexSearch = async (q) => (await getJSON(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(q)}`)).pairs || [];
export const dexToken = async (addr) => (await getJSON(`https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(addr)}`)).pairs || [];
async function goplus(gp, addr) {
  const url = gp === 'solana'
    ? `https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses=${addr}`
    : `https://api.gopluslabs.io/api/v1/token_security/${gp}?contract_addresses=${addr}`;
  const j = await getJSON(url);
  return j.result ? Object.values(j.result)[0] || null : null;
}
const rugcheck = (addr) => getJSON(`https://api.rugcheck.xyz/v1/tokens/${addr}/report/summary`);

const liq = (p) => p?.liquidity?.usd || 0;
const sameSymbol = (a, b) => String(a || '').replace(/^\$/, '').toLowerCase() === String(b || '').replace(/^\$/, '').toLowerCase();

/** Pick the CoinGecko coin the user most likely means. */
function pickCoin(coins, q) {
  const clean = q.replace(/^\$/, '').trim().toLowerCase();
  const ranked = coins.filter((c) => c.market_cap_rank);
  const exact = ranked.filter((c) => sameSymbol(c.symbol, clean) || c.name.toLowerCase() === clean || c.id === clean)
    .sort((a, b) => a.market_cap_rank - b.market_cap_rank);
  return exact[0] || (ranked[0] && ranked[0].market_cap_rank < 3000 && (ranked[0].name.toLowerCase().includes(clean) || clean.includes(ranked[0].symbol.toLowerCase())) ? ranked[0] : null);
}

/** Main entry: find the real token for a name/ticker and gather market + security data. */
// Our own token. Other tokens using the same name/ticker are not ours, so "ROTAN" always resolves here.
export const OFFICIAL = { symbol: 'ROTAN', name: 'Rotan Agent', chain: 'base', address: '0xD6796E183D5F69652E0f76791E2D8693d62BcCCC' };
const isOfficialQuery = (q) => /^(\$?rotan|rotan agent|rotanagent)$/i.test(q.trim());

export async function scout(query) {
  const q = String(query).replace(/^\$/, '').trim();
  if (isOfficialQuery(q)) return scoutOfficial();
  let cgBusy = false;
  const coins = await cgSearch(q).catch(() => { cgBusy = true; return []; });
  let coin = pickCoin(coins, q);

  let cg = null, chain = null, address = null, pairs = [], listed = !!coin, native = false;
  if (coin) {
    cg = await cgCoin(coin.id).catch(() => { cgBusy = true; return null; });
  }
  if (cg) {
    const all = Object.entries(cg.detail_platforms || {}).filter(([k, v]) => k && v?.contract_address);
    const plats = all.filter(([k]) => PLATFORMS[k]);
    if (!all.length) native = true;
    else if (!plats.length) {
      // a chain we have no security scanner for — still use its DEX data
      const [k, v] = all[0];
      const ps = await dexToken(v.contract_address).catch(() => []);
      address = v.contract_address; pairs = ps; chain = ps[0]?.chainId || k;
    }
    // choose the chain where the token actually trades the most
    let best = { liq: -1 };
    for (const [k, v] of plats.slice(0, 3)) {
      const ps = await dexToken(v.contract_address).catch(() => []);
      const mine = ps.filter((p) => p.chainId === PLATFORMS[k].dex);
      const total = mine.reduce((s, p) => s + liq(p), 0);
      if (total > best.liq) best = { liq: total, k, addr: v.contract_address, pairs: mine };
    }
    if (best.k) { chain = PLATFORMS[best.k].dex; address = best.addr; pairs = best.pairs; }
  } else {
    listed = false;
    // not on CoinGecko: take the most liquid DEX token whose ticker or name matches
    const ps = (await dexSearch(q).catch(() => [])).filter((p) => sameSymbol(p.baseToken?.symbol, q) || String(p.baseToken?.name || '').toLowerCase() === q.toLowerCase());
    const groups = {};
    for (const p of ps) { const key = `${p.chainId}:${p.baseToken.address}`; (groups[key] ||= []).push(p); }
    const top = Object.values(groups).sort((a, b) => b.reduce((s, p) => s + liq(p), 0) - a.reduce((s, p) => s + liq(p), 0))[0];
    if (top) { chain = top[0].chainId; address = top[0].baseToken.address; pairs = top; }
  }
  if (!cg && !pairs.length) return null;

  pairs.sort((a, b) => liq(b) - liq(a));
  const main = pairs[0] || null;
  const symbol = (cg?.symbol || main?.baseToken?.symbol || q).toUpperCase();
  if (cgBusy && !cg) listed = null; // unknown: CoinGecko was busy

  // copycats: other tokens using the same ticker on DEXes
  const lookalikes = (await dexSearch(symbol).catch(() => []))
    .filter((p) => sameSymbol(p.baseToken?.symbol, symbol) && p.baseToken.address !== address);
  const copycatSet = new Map();
  for (const p of lookalikes) copycatSet.set(`${p.chainId}:${p.baseToken.address}`, p.chainId);
  const copycats = { count: copycatSet.size, chains: [...new Set(copycatSet.values())].slice(0, 5).map(chainName) };

  // security
  let sec = null, rug = null;
  const gp = DEX_TO[chain]?.gp;
  if (address && gp) {
    [sec, rug] = await Promise.all([
      goplus(gp, address).catch(() => null),
      gp === 'solana' ? rugcheck(address).catch(() => null) : null,
    ]);
  }

  const md = cg?.market_data;
  const totalLiq = pairs.reduce((s, p) => s + liq(p), 0);
  const created = pairs.map((p) => p.pairCreatedAt).filter(Boolean).sort((a, b) => a - b)[0] || null;
  const tx = main?.txns?.h24 || null;
  const market = {
    price: num(md?.current_price?.usd) ?? num(main?.priceUsd),
    change1h: num(md?.price_change_percentage_1h_in_currency?.usd) ?? num(main?.priceChange?.h1),
    change24h: num(md?.price_change_percentage_24h) ?? num(main?.priceChange?.h24),
    change7d: num(md?.price_change_percentage_7d),
    marketCap: num(md?.market_cap?.usd) || num(main?.marketCap),
    fdv: num(md?.fully_diluted_valuation?.usd) || num(main?.fdv),
    volume24h: num(md?.total_volume?.usd) || num(main?.volume?.h24),
    dexVolume24h: pairs.reduce((s, p) => s + (p.volume?.h24 || 0), 0),
    liquidity: totalLiq || null,
    athDrawdown: num(md?.ath_change_percentage?.usd),
    rank: cg?.market_cap_rank || null,
    buys24h: tx?.buys ?? null,
    sells24h: tx?.sells ?? null,
    pairAgeDays: created ? Math.max(0, Math.floor((Date.now() - created) / 86400000)) : null,
    pools: pairs.length,
  };

  const security = summarizeSecurity(sec, rug, gp);
  const risk = rateRisk({ market, security, listed, native, copycats });

  return {
    name: cg?.name || main?.baseToken?.name || q,
    symbol,
    image: cg?.image?.large || main?.info?.imageUrl || null,
    chain: chain ? chainName(chain) : native ? 'Own blockchain' : null,
    address,
    native,
    listed,
    categories: (cg?.categories || []).filter(Boolean).slice(0, 4),
    market,
    security,
    copycats,
    risk,
    links: {
      chart: main?.url || (cg ? `https://www.coingecko.com/en/coins/${cg.id}` : null),
      coingecko: cg ? `https://www.coingecko.com/en/coins/${cg.id}` : null,
      website: cg?.links?.homepage?.find(Boolean) || main?.info?.websites?.[0]?.url || null,
      security: address && gp ? (gp === 'solana' ? `https://rugcheck.xyz/tokens/${address}` : `https://gopluslabs.io/token-security/${gp}/${address}`) : null,
    },
  };
}

/** The official $ROTAN token: always the address published on rotanagent.xyz. */
async function scoutOfficial() {
  const pairs = (await dexToken(OFFICIAL.address).catch(() => [])).filter((p) => p.chainId === OFFICIAL.chain).sort((a, b) => liq(b) - liq(a));
  const main = pairs[0] || null;
  const lookalikes = (await dexSearch(OFFICIAL.symbol).catch(() => []))
    .filter((p) => sameSymbol(p.baseToken?.symbol, OFFICIAL.symbol) && p.baseToken.address.toLowerCase() !== OFFICIAL.address.toLowerCase());
  const set = new Map(); for (const p of lookalikes) set.set(`${p.chainId}:${p.baseToken.address}`, p.chainId);
  const copycats = { count: set.size, chains: [...new Set(set.values())].slice(0, 5).map(chainName) };
  const created = pairs.map((p) => p.pairCreatedAt).filter(Boolean).sort((a, b) => a - b)[0] || null;
  const tx = main?.txns?.h24 || null;
  const market = {
    price: num(main?.priceUsd), change1h: num(main?.priceChange?.h1), change24h: num(main?.priceChange?.h24), change7d: null,
    marketCap: num(main?.marketCap), fdv: num(main?.fdv), volume24h: num(main?.volume?.h24), dexVolume24h: pairs.reduce((s, p) => s + (p.volume?.h24 || 0), 0),
    liquidity: pairs.reduce((s, p) => s + liq(p), 0) || null, athDrawdown: null, rank: null,
    buys24h: tx?.buys ?? null, sells24h: tx?.sells ?? null,
    pairAgeDays: created ? Math.max(0, Math.floor((Date.now() - created) / 86400000)) : null, pools: pairs.length,
  };
  const risk = rateRisk({ market, security: null, listed: false, native: false, copycats });
  risk.reasons.unshift({ level: 'info', why: 'This is the official $ROTAN contract published on rotanagent.xyz — any other ROTAN is not ours' });
  return {
    name: OFFICIAL.name, symbol: OFFICIAL.symbol, image: main?.info?.imageUrl || null, chain: chainName(OFFICIAL.chain),
    address: OFFICIAL.address, native: false, listed: false, official: true, categories: [], market, security: null, copycats, risk,
    links: { chart: main?.url || `https://dexscreener.com/${OFFICIAL.chain}/${OFFICIAL.address}`, coingecko: null, website: 'https://rotanagent.xyz/about.html#token', security: null },
  };
}

/** Turn raw GoPlus / RugCheck output into plain checks. */
function summarizeSecurity(s, rug, gp) {
  if (!s && !rug) return null;
  const checks = [];
  // ok = passed · bad = plain-words warning shown when it fails
  const add = (label, ok, bad, note = '') => checks.push({ label, ok, bad, note });
  const top10 = (s?.holders || []).filter((h) => !Number(h.is_locked)).slice(0, 10).reduce((sum, h) => sum + Number(h.percent || 0), 0) * 100;
  if (gp === 'solana') {
    if (s) {
      add('No one can mint more tokens', s.mintable?.status !== '1', 'Mint authority is still active — more tokens can be created');
      add('Wallets can’t be frozen', s.freezable?.status !== '1', 'Freeze authority is still active — wallets can be frozen');
      add('Balances can’t be changed by an admin', s.balance_mutable_authority?.status !== '1', 'An admin can change balances');
      add('No transfer fee', !(Number(s.transfer_fee?.fee_rate || 0) > 0), 'Transfers carry a fee');
      add('Token info is locked', s.metadata_mutable?.status !== '1', 'Name, logo and links can still be changed by the owner');
    }
    if (rug?.lpLockedPct !== undefined) add('Liquidity mostly locked', rug.lpLockedPct >= 50, `Only ${Math.round(rug.lpLockedPct)}% of liquidity is locked`, `${Math.round(rug.lpLockedPct)}% locked`);
  } else if (s) {
    const buy = Number(s.buy_tax || 0) * 100, sell = Number(s.sell_tax || 0) * 100;
    const owner = String(s.owner_address || '').toLowerCase();
    const renounced = (!owner || /^0x0+$/.test(owner) || owner.endsWith('dead')) && s.can_take_back_ownership !== '1';
    add('Can be sold (not a honeypot)', s.is_honeypot !== '1' && s.cannot_sell_all !== '1', 'Honeypot — buyers may not be able to sell');
    add('Low buy / sell tax', buy <= 5 && sell <= 5, `High tax — buy ${buy.toFixed(1)}%, sell ${sell.toFixed(1)}%`, `buy ${buy.toFixed(1)}% · sell ${sell.toFixed(1)}%`);
    add('Contract code is public', s.is_open_source === '1', 'Contract code is not public');
    add('No hidden owner', s.hidden_owner !== '1', 'The contract has a hidden owner');
    add('Owner can’t change balances', s.owner_change_balance !== '1', 'The owner can change balances');
    add('No one can mint more tokens', s.is_mintable !== '1' || renounced, 'More tokens can be minted');
    add('Ownership renounced', renounced, 'The owner still controls the contract');
    add('Trading can’t be paused', s.transfer_pausable !== '1' || renounced, 'The owner can pause trading');
    add('No blacklist', s.is_blacklisted !== '1' || renounced, 'The owner can blacklist wallets');
  }
  return {
    checks,
    holders: num(s?.holder_count),
    top10Pct: top10 ? Math.round(top10 * 10) / 10 : null,
    rugScore: rug ? num(rug.score_normalised) : null,
    source: gp === 'solana' ? 'GoPlus + RugCheck' : 'GoPlus',
  };
}

/** Fixed, explainable rules → Low / Medium / High / Very high. */
function rateRisk({ market, security, listed, native, copycats }) {
  const reasons = [];
  let level = 0; // 0 low, 1 medium, 2 high, 3 very high
  const flag = (l, why) => { level = Math.max(level, l); reasons.push({ level: ['low', 'medium', 'high', 'very high'][l], why }); };
  const failed = (security?.checks || []).filter((c) => !c.ok);
  for (const c of failed) {
    if (/honeypot|sold/i.test(c.label)) flag(3, c.bad);
    else if (/mint|frozen|balances|hidden|paused|tax/i.test(c.label)) flag(2, c.bad);
    else flag(1, c.bad);
  }
  if (!native) {
    if (market.liquidity !== null && market.liquidity < 10_000) flag(2, 'Very little liquidity — price can swing wildly and exits are hard');
    else if (market.liquidity !== null && market.liquidity < 100_000) flag(1, 'Thin liquidity');
    if (market.pairAgeDays !== null && market.pairAgeDays < 2) flag(2, 'Brand new — trading started less than 2 days ago');
    else if (market.pairAgeDays !== null && market.pairAgeDays < 14) flag(1, 'Young token — trading started less than 2 weeks ago');
    if (security?.top10Pct > 50) flag(2, `Top 10 wallets hold about ${Math.round(security.top10Pct)}% (may include exchanges/pools)`);
    else if (security?.top10Pct > 30) flag(1, `Top 10 wallets hold about ${Math.round(security.top10Pct)}% (may include exchanges/pools)`);
    if (!security) flag(1, 'Contract security could not be checked on this chain');
  }
  if (listed === false) flag(1, 'Not listed on CoinGecko — little track record');
  if (market.change24h !== null && Math.abs(market.change24h) > 40) flag(1, `Extreme 24h move (${market.change24h > 0 ? '+' : ''}${market.change24h.toFixed(0)}%)`);
  if (copycats.count >= 3 && !native) reasons.push({ level: 'info', why: `${copycats.count} other tokens use the same ticker — double-check the contract before buying` });
  if (!reasons.length) reasons.push({ level: 'low', why: 'No red flags in the checks we ran' });
  return { level: ['Low', 'Medium', 'High', 'Very high'][level], score: level, reasons };
}

/** What is trending on CoinGecko right now. */
export async function trendingCoins(n = 10) {
  const j = await cached('trending', 5 * 60_000, () => getJSON('https://api.coingecko.com/api/v3/search/trending'));
  return (j.coins || []).slice(0, n).map(({ item: c }) => ({
    name: c.name, symbol: String(c.symbol || '').toUpperCase(), image: c.large || c.thumb, rank: c.market_cap_rank || null,
    price: num(c.data?.price), change24h: num(c.data?.price_change_percentage_24h?.usd),
    marketCap: c.data?.market_cap || null, volume24h: c.data?.total_volume || null,
    url: `https://www.coingecko.com/en/coins/${c.id}`,
  }));
}
