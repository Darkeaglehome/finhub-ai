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
 * Günlük mumları aynı takvim gününe (UTC) göre tek mumda toplar.
 * Yahoo artımlı güncellemede aynı gün için intraday zaman damgası döndürebilir;
 * bu durum grafikte aynı gün için birden fazla mum çizilmesini engeller.
 */
export function collapseDailyCandles(candles) {
  const list = (candles || []).filter((c) => Number.isFinite(c?.time)).sort((a, b) => a.time - b.time);
  const out = [];
  const byDay = new Map();
  for (const c of list) {
    const day = Math.floor(c.time / 86400);
    const prev = byDay.get(day);
    if (!prev) {
      const entry = { ...c };
      byDay.set(day, entry);
      out.push(entry);
    } else {
      prev.high = Math.max(prev.high, c.high);
      prev.low = Math.min(prev.low, c.low);
      prev.close = c.close;
      prev.volume = c.volume;
    }
  }
  return out;
}

/**
 * Eski mum dizisi ile yeni gelen mum dizisini `time` anahtarına göre birleştirir.
 * Aynı timestamp varsa güncel mum eskisinin üzerine yazar.
 * `options.daily` verilirse aynı takvim gününe ait mumlar tek mumda birleştirilir.
 */
export function mergeCandles(existingCandles, incomingCandles, maxBars = 400, options = {}) {
  const daily = Boolean(options.daily);
  const base = daily ? collapseDailyCandles(existingCandles) : existingCandles || [];
  const incoming = daily ? collapseDailyCandles(incomingCandles) : incomingCandles || [];
  const keyOf = (c) => (daily ? Math.floor(c.time / 86400) : c.time);
  const map = new Map();
  for (const c of base) {
    if (Number.isFinite(c?.time)) map.set(keyOf(c), c);
  }
  let added = 0;
  let updated = 0;
  for (const c of incoming) {
    if (!Number.isFinite(c?.time)) continue;
    const key = keyOf(c);
    if (map.has(key)) {
      updated++;
      const prev = map.get(key);
      // Günlük mumda mevcut zaman damgasını koru, fiyat/hacmi güncelle
      map.set(key, daily ? { ...c, time: prev.time } : c);
    } else {
      added++;
      map.set(key, c);
    }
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
