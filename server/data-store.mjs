import { readJsonFile, writeJsonFile } from './storage.mjs';

const CACHE_DIR = 'finhub-cache';
const CUSTOM_WATCHLIST_FILE = `${CACHE_DIR}/custom-watchlist.json`;

function safeFileName(symbol, interval) {
  const s = String(symbol).toUpperCase().replace(/[^A-Z0-9.^=\-]/g, '_');
  const i = String(interval).toLowerCase().replace(/[^a-z0-9]/g, '_');
  return `${CACHE_DIR}/${s}__${i}.json`;
}

export async function loadStoredSeries(symbol, interval) {
  const fp = safeFileName(symbol, interval);
  const parsed = await readJsonFile(fp);
  if (!Array.isArray(parsed?.candles) || parsed.candles.length === 0) return null;
  return parsed;
}

export async function saveStoredSeries(symbol, interval, record) {
  const fp = safeFileName(symbol, interval);
  await writeJsonFile(fp, record);
}

/**
 * Eski mum dizisi ile yeni gelen mum dizisini `time` anahtarına göre birleştirir.
 * Aynı timestamp varsa güncel mum eskisinin üzerine yazar.
 */
export function mergeCandles(existingCandles, incomingCandles, maxBars = 400) {
  const map = new Map();
  for (const c of existingCandles || []) {
    if (Number.isFinite(c?.time)) map.set(c.time, c);
  }
  let added = 0;
  let updated = 0;
  for (const c of incomingCandles || []) {
    if (!Number.isFinite(c?.time)) continue;
    if (map.has(c.time)) updated++;
    else added++;
    map.set(c.time, c);
  }
  const merged = Array.from(map.values()).sort((a, b) => a.time - b.time);
  return {
    candles: merged.length > maxBars ? merged.slice(-maxBars) : merged,
    added,
    updated,
  };
}

/** Kullanıcının takip listesine eklediği semboller (sunucuda kalıcı) */
export async function loadCustomWatchlist() {
  try {
    const parsed = await readJsonFile(CUSTOM_WATCHLIST_FILE);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((it) => it && typeof it.symbol === 'string')
      .map((it) => ({
        symbol: it.symbol.toUpperCase(),
        name: typeof it.name === 'string' && it.name ? it.name : it.symbol.toUpperCase(),
        sector: typeof it.sector === 'string' && it.sector ? it.sector : 'Takip Listem',
        basePrice: Number.isFinite(it.basePrice) ? it.basePrice : 100,
      }));
  } catch {
    return [];
  }
}

export async function saveCustomWatchlist(items) {
  return writeJsonFile(CUSTOM_WATCHLIST_FILE, items);
}
