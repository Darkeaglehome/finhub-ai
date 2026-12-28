/**
 * Yahoo Finance temel verileri (hisse sayısı / fiili dolaşım).
 * Tahtacı toplama tahmininde "fiili dolaşımdaki payın yüzdesi" için kullanılır.
 * 24 saat diske/belleğe önbelleklenir; erişilemezse null döner (çağıran taraf yedek modele geçer).
 */
import { readJsonFile, writeJsonFile } from './storage.mjs';

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const NEGATIVE_TTL_MS = 60 * 60 * 1000;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const mem = new Map();
let authCache = null; // { cookie, crumb, ts }

function cacheKey(symbol) {
  return `finhub-cache/float-${encodeURIComponent(symbol)}.json`;
}

function getSetCookies(headers) {
  if (typeof headers.getSetCookie === 'function') return headers.getSetCookie();
  const raw = headers.get('set-cookie');
  return raw ? [raw] : [];
}

async function getYahooAuth() {
  if (authCache && Date.now() - authCache.ts < 60 * 60 * 1000) return authCache;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const r1 = await fetch('https://fc.yahoo.com', {
      headers: { 'User-Agent': UA },
      redirect: 'manual',
      signal: controller.signal,
    });
    const cookie = getSetCookies(r1.headers)
      .map((c) => String(c).split(';')[0])
      .filter(Boolean)
      .join('; ');
    if (!cookie) return null;
    const r2 = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', {
      headers: { 'User-Agent': UA, Cookie: cookie },
      signal: controller.signal,
    });
    if (!r2.ok) return null;
    const crumb = (await r2.text()).trim();
    if (!crumb || crumb.length > 40) return null;
    authCache = { cookie, crumb, ts: Date.now() };
    return authCache;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFloatShares(symbol) {
  const auth = await getYahooAuth();
  if (!auth) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const url =
      `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}` +
      `?modules=defaultKeyStatistics,price&crumb=${encodeURIComponent(auth.crumb)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json', Cookie: auth.cookie },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    const stats = json?.quoteSummary?.result?.[0]?.defaultKeyStatistics;
    const candidates = [
      stats?.floatShares?.raw,
      stats?.sharesOutstanding?.raw,
      stats?.impliedSharesOutstanding?.raw,
    ];
    for (const v of candidates) {
      if (Number.isFinite(v) && v > 0) return v;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Hissenin fiili dolaşımdaki pay sayısını (float shares) döndürür.
 * Bulunamazsa null döner.
 */
export async function getFloatShares(symbol) {
  const sym = String(symbol || '').toUpperCase();
  if (!sym) return null;

  const m = mem.get(sym);
  if (m && Date.now() - m.ts < (m.value ? CACHE_TTL_MS : NEGATIVE_TTL_MS)) {
    return m.value;
  }

  const cached = await readJsonFile(cacheKey(sym));
  if (cached && Date.now() - (cached.updatedAtMs || 0) < CACHE_TTL_MS) {
    const val = Number.isFinite(cached.floatShares) && cached.floatShares > 0 ? cached.floatShares : null;
    mem.set(sym, { ts: Date.now(), value: val });
    return val;
  }

  const value = await fetchFloatShares(sym);
  mem.set(sym, { ts: Date.now(), value });
  if (value) {
    await writeJsonFile(cacheKey(sym), { symbol: sym, floatShares: value, updatedAtMs: Date.now() });
  }
  return value;
}
