/**
 * Tarama havuzu: sembolleri Yahoo günlük mumlarıyla tarar.
 * Tatrama.txt dosyalarındaki kurallara göre üç tarama destekler:
 *  - ema   : EMA Pro v2 (tatrama.txt)
 *  - hacim : Hacim Patlaması (Hacim Patlaması.txt)
 *  - dip   : Dip Tarama (dip_tarama.txt)
 */
import { analyzeEmaProV2, analyzeHacimPatlamasi, analyzeDipTarama } from './indicators.mjs';

const SCAN_LOOKBACK_DAYS = 300;

const ANALYZERS = {
  ema: analyzeEmaProV2,
  hacim: analyzeHacimPatlamasi,
  dip: analyzeDipTarama,
};

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const idx = next++;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

export async function scanTaramaPool(pool, fetchCandles, scanKey = 'ema', options = {}) {
  const analyzeFn = ANALYZERS[scanKey] || analyzeEmaProV2;
  const lookbackDays = options.lookbackDays || SCAN_LOOKBACK_DAYS;
  const sinceSec = Math.floor(Date.now() / 1000) - lookbackDays * 86400;

  const rows = await mapLimit(pool, options.concurrency || 12, async (item) => {
    try {
      const res = await fetchCandles(item.symbol, '1d', sinceSec);
      const candles = res?.candles;
      if (!candles || candles.length < 60) return null;
      const metrics = analyzeFn(candles);
      if (!metrics) return null;
      return {
        ...metrics,
        symbol: item.symbol,
        name: item.name || item.symbol,
        sector: item.sector || '',
        market: item.market || (item.symbol.endsWith('.IS') ? 'BIST' : 'GLOBAL'),
      };
    } catch {
      return null;
    }
  });
  return rows.filter(Boolean);
}

export async function scanEmaProPool(pool, fetchCandles, options = {}) {
  return scanTaramaPool(pool, fetchCandles, 'ema', options);
}

const STATUS_ORDER = { AL: 0, SAT: 1, STOP: 2, POZİSYON: 3, NAKİT: 4 };

export function sortEmaProRows(rows) {
  return [...rows].sort((a, b) => {
    const sa = STATUS_ORDER[a.status] ?? 9;
    const sb = STATUS_ORDER[b.status] ?? 9;
    if (sa !== sb) return sa - sb;
    const ba = a.lastSignal ? a.lastSignal.barsAgo : 9999;
    const bb = b.lastSignal ? b.lastSignal.barsAgo : 9999;
    if (ba !== bb) return ba - bb;
    return (b.volRatio || 0) - (a.volRatio || 0);
  });
}

/** Hacim ve Dip tarama sonuçlarını hacim oranı büyükten küçüğe sıralar. */
export function sortByVolRatio(rows) {
  return [...rows].sort((a, b) => {
    if (b.volRatio !== a.volRatio) return b.volRatio - a.volRatio;
    return (b.tlVol || 0) - (a.tlVol || 0);
  });
}
