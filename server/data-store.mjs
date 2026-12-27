import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(__dirname, 'cache');
const CUSTOM_WATCHLIST_FILE = path.join(CACHE_DIR, 'custom-watchlist.json');

if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

function safeFileName(symbol, interval) {
  const s = String(symbol).toUpperCase().replace(/[^A-Z0-9.^=\-]/g, '_');
  const i = String(interval).toLowerCase().replace(/[^a-z0-9]/g, '_');
  return path.join(CACHE_DIR, `${s}__${i}.json`);
}

export function loadStoredSeries(symbol, interval) {
  const fp = safeFileName(symbol, interval);
  if (!fs.existsSync(fp)) return null;
  try {
    const raw = fs.readFileSync(fp, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.candles) || parsed.candles.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSeries(symbol, interval, record) {
  const fp = safeFileName(symbol, interval);
  try {
    const tmp = `${fp}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(record), 'utf-8');
    fs.renameSync(tmp, fp);
  } catch {
    // ignore disk write errors gracefully
  }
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
export function loadCustomWatchlist() {
  try {
    if (!fs.existsSync(CUSTOM_WATCHLIST_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(CUSTOM_WATCHLIST_FILE, 'utf-8'));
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

export function saveCustomWatchlist(items) {
  try {
    const tmp = `${CUSTOM_WATCHLIST_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(items, null, 2), 'utf-8');
    fs.renameSync(tmp, CUSTOM_WATCHLIST_FILE);
    return true;
  } catch {
    return false;
  }
}
