import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runQuantitativeAIAnalysis, analyzeVolumeSurgeMetrics, calculateTahtaciAccumulation } from './indicators.mjs';
import { getFloatShares } from './fundamentals.mjs';
import {
  loadStoredSeries,
  saveStoredSeries,
  mergeCandles,
  collapseDailyCandles,
  loadCustomWatchlist,
  saveCustomWatchlist,
} from './data-store.mjs';
import { SYMBOL_GROUPS, WATCHLIST } from './catalog.mjs';
import { scanEmaProPool, sortEmaProRows, scanTaramaPool, sortByVolRatio } from './ema-pro-scan.mjs';
import { BIST_GROUPS } from './bist-groups.mjs';
import { getSymbolDirectory, searchSymbolDirectory } from './symbol-directory.mjs';
import { getBistDirectory, searchBistDirectory } from './bist-directory.mjs';
import { getCryptoDirectory } from './crypto-directory.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(express.json({ limit: '1mb' }));

// İzleme listesi kategorileri (catalog.mjs) + kullanıcının eklediği özel liste
const VALID_GROUPS = [
  'stocks',
  'etf',
  'commodities',
  'indices',
  'indices_us',
  'indices_eu',
  'indices_asia',
  'indices_sa',
  'indices_africa',
  'indices_oceania',
  'indices_other',
  'indices_misc',
  'rates',
  'forex',
  'crypto',
  'bist30',
  'bist100',
  'bist500',
  'bist',
  'global',
  'custom',
];
const ALL_KNOWN = new Map(WATCHLIST.map((w) => [w.symbol, w]));

const withoutSymbols = (list, exclude) => {
  const ex = new Set((exclude || []).map((it) => it.symbol));
  return (list || []).filter((it) => !ex.has(it.symbol));
};

async function getGroupItems(group) {
  if (group === 'custom') return await loadCustomWatchlist();
  if (group === 'crypto') return getCryptoDirectory();
  if (group === 'bist30' || group === 'bist100' || group === 'bist500' || group === 'bist') {
    const dir = await getBistDirectory(SYMBOL_GROUPS.bist);
    // BIST 100 grubunda BIST 30 kağıtlarını gösterme
    if (group === 'bist100') {
      const list = withoutSymbols(dir.groups.xu100, dir.groups.xu030);
      return list.length ? list : dir.groups.xu100 || SYMBOL_GROUPS.bist;
    }
    // BIST 500 grubunda hem BIST 30 hem BIST 100 hisselerini gösterme
    if (group === 'bist500') {
      const list = withoutSymbols(dir.groups.xu500, [...(dir.groups.xu100 || []), ...(dir.groups.xu030 || [])]);
      return list.length ? list : dir.groups.xu500 || SYMBOL_GROUPS.bist;
    }
    const key = group === 'bist30' ? 'xu030' : 'all';
    return dir.groups[key] || SYMBOL_GROUPS.bist;
  }
  return SYMBOL_GROUPS[group] || SYMBOL_GROUPS.stocks;
}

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

const INTERVAL_CONFIG = {
  '15m': { yahooInterval: '15m', yahooRange: '1mo', stepSec: 900, bars: 220 },
  '1h': { yahooInterval: '60m', yahooRange: '3mo', stepSec: 3600, bars: 240 },
  '4h': { yahooInterval: '60m', yahooRange: '6mo', stepSec: 14400, aggregate: 4, bars: 240 },
  '1d': { yahooInterval: '1d', yahooRange: '2y', stepSec: 86400, bars: 260 },
  '1wk': { yahooInterval: '1wk', yahooRange: '5y', stepSec: 604800, bars: 220 },
};

// Bellek içi kısa koruma (çok sık aynı sembol istenirse gereksiz HTTP isteği atma)
const memCooldownMs = {
  '15m': 20_000,
  '1h': 30_000,
  '4h': 45_000,
  '1d': 60_000,
  '1wk': 120_000,
};
const memCache = new Map();

function seededRandom(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateFallbackCandles(symbol, interval) {
  const cfg = INTERVAL_CONFIG[interval] || INTERVAL_CONFIG['1d'];
  const meta = WATCHLIST.find((w) => w.symbol === symbol);
  const startBase = meta ? meta.basePrice : 100 + (symbol.charCodeAt(0) % 90);
  const rand = seededRandom(`${symbol}-${interval}`);
  const count = cfg.bars;
  const nowSec = Math.floor(Date.now() / 1000);
  const step = cfg.stepSec;
  const candles = [];

  // Rejime göre hafif trend üret (gerçekçi mum yapısı)
  const driftBias = (rand() - 0.46) * 0.004;
  const volFactor = interval === '15m' ? 0.006 : interval === '1h' ? 0.01 : interval === '4h' ? 0.016 : interval === '1wk' ? 0.036 : 0.022;
  let price = startBase * (0.85 + rand() * 0.25);

  for (let i = count; i >= 0; i--) {
    const t = Math.floor((nowSec - i * step) / step) * step;
    const wave = Math.sin(i / 14) * volFactor * 0.35 + Math.cos(i / 31) * volFactor * 0.25;
    const shock = (rand() - 0.5) * volFactor * 2.1;
    const open = price;
    const close = Math.max(1, open * (1 + driftBias + wave * 0.3 + shock));
    const wickUp = Math.abs(rand() * volFactor * 0.85);
    const wickDown = Math.abs(rand() * volFactor * 0.85);
    const high = Math.max(open, close) * (1 + wickUp);
    const low = Math.min(open, close) * (1 - wickDown);
    const volume = Math.round(
      (1_200_000 + rand() * 2_800_000) * (1 + Math.abs(close - open) / open * 25)
    );
    candles.push({
      time: t,
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume,
    });
    price = close;
  }

  // Son fiyatı yaklaşık basePrice civarına normalize etme (küçük rastgelelik kalsın)
  return candles;
}

function aggregateCandles(candles, factor) {
  if (!factor || factor <= 1) return candles;
  const out = [];
  for (let i = 0; i < candles.length; i += factor) {
    const chunk = candles.slice(i, i + factor);
    if (!chunk.length) continue;
    out.push({
      time: chunk[0].time,
      open: chunk[0].open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1].close,
      volume: chunk.reduce((a, b) => a + (b.volume || 0), 0),
    });
  }
  return out;
}

async function fetchYahooCandles(symbol, interval, sinceTimestampSec = null, overrides = null) {
  const cfg = {
    ...(INTERVAL_CONFIG[interval] || INTERVAL_CONFIG['1d']),
    ...(overrides || {}),
  };
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  const nowSec = Math.floor(Date.now() / 1000);
  const queryParams = sinceTimestampSec
    ? `interval=${cfg.yahooInterval}&period1=${Math.max(0, Math.floor(sinceTimestampSec))}&period2=${nowSec}&includePrePost=false&events=div%2Csplit`
    : `interval=${cfg.yahooInterval}&range=${cfg.yahooRange}&includePrePost=false&events=div%2Csplit`;

  let lastError = null;

  for (const host of hosts) {
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?${queryParams}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'application/json',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (!res.ok) throw new Error(`Yahoo (${host}) HTTP ${res.status}`);
      const data = await res.json();
      const result = data?.chart?.result?.[0];
      if (!result) {
        throw new Error(`Yahoo (${host}) boş veri döndürdü`);
      }

      const timestamps = result.timestamp || [];
      const quote = result.indicators?.quote?.[0] || {};
      const raw = [];
      const seen = new Set();

      for (let i = 0; i < timestamps.length; i++) {
        const t = timestamps[i];
        const o = quote.open?.[i];
        const h = quote.high?.[i];
        const l = quote.low?.[i];
        const c = quote.close?.[i];
        const v = quote.volume?.[i] ?? 0;
        if (
          !Number.isFinite(t) ||
          !Number.isFinite(o) ||
          !Number.isFinite(h) ||
          !Number.isFinite(l) ||
          !Number.isFinite(c) ||
          seen.has(t)
        ) {
          continue;
        }
        seen.add(t);
        raw.push({
          time: t,
          open: Number(o.toFixed(o < 10 ? 4 : 2)),
          high: Number(h.toFixed(h < 10 ? 4 : 2)),
          low: Number(l.toFixed(l < 10 ? 4 : 2)),
          close: Number(c.toFixed(c < 10 ? 4 : 2)),
          volume: Math.max(0, Math.round(v)),
        });
      }

      raw.sort((a, b) => a.time - b.time);
      const candles = cfg.aggregate ? aggregateCandles(raw, cfg.aggregate) : raw;
      if (!sinceTimestampSec && candles.length < 40) {
        throw new Error('Yetersiz canlı mum sayısı');
      }

      const meta = result.meta || {};
      return {
        candles: sinceTimestampSec ? candles : candles.slice(-cfg.bars),
        meta: {
          currency: meta.currency || (symbol.toUpperCase().endsWith('.IS') ? 'TRY' : 'USD'),
          exchangeName: meta.exchangeName || meta.fullExchangeName || 'US',
          shortName: meta.shortName || meta.longName || symbol,
          regularMarketPrice: meta.regularMarketPrice ?? candles[candles.length - 1]?.close,
          chartPreviousClose: meta.chartPreviousClose ?? candles[candles.length - 2]?.close,
        },
        source: 'yahoo-live',
      };
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error('Yahoo Finance verisine erişilemedi');
}

async function getMarketData(symbolRaw, intervalRaw, forceRefresh = false) {
  const symbol = String(symbolRaw || 'NVDA').toUpperCase().replace(/[^A-Z0-9.\-^=]/g, '');
  const interval = INTERVAL_CONFIG[intervalRaw] ? intervalRaw : '1d';
  const cfg = INTERVAL_CONFIG[interval];
  const cacheKey = `${symbol}:${interval}`;
  const cooldown = memCooldownMs[interval] || 60_000;

  // 1) Çok yeni çekilmişse bellekteki sonucu doğrudan dön
  const mem = memCache.get(cacheKey);
  if (!forceRefresh && mem && Date.now() - mem.ts < cooldown) {
    return {
      ...mem.payload,
      syncInfo: {
        ...mem.payload.syncInfo,
        mode: 'cached',
        fetchedBars: 0,
      },
    };
  }

  // 2) Diskte kayıtlı geçmiş var mı kontrol et (sunucu kapansa bile kaldığı yerden devam)
  const stored = await loadStoredSeries(symbol, interval);
  if (stored && interval === '1d') stored.candles = collapseDailyCandles(stored.candles);
  let data = null;
  let syncMode = 'full';
  let fetchedBars = 0;

  if (stored && stored.source === 'yahoo-live' && stored.candles?.length >= 40) {
    const lastCandle = stored.candles[stored.candles.length - 1];
    const ageMs = Date.now() - (stored.updatedAtMs || 0);

    // Eğer disk verisi yeterince tazeyse ağa bile gitme
    if (!forceRefresh && ageMs < cooldown) {
      data = {
        candles: stored.candles,
        meta: stored.meta,
        source: stored.source,
      };
      syncMode = 'cached';
      fetchedBars = 0;
    } else {
      // Sadece kaldığı yerden (son mum - 1 periyot örtüşme ile açık mumu da güncellemek için) çek
      const sinceSec = lastCandle.time - cfg.stepSec;
      try {
        const delta = await fetchYahooCandles(symbol, interval, sinceSec);
        const merged = mergeCandles(stored.candles, delta.candles, cfg.bars + 40, { daily: interval === '1d' });
        const finalCandles = merged.candles.slice(-cfg.bars);
        fetchedBars = delta.candles.length;
        syncMode = 'incremental';

        data = {
          candles: finalCandles,
          meta: {
            ...stored.meta,
            ...delta.meta,
            regularMarketPrice: delta.meta.regularMarketPrice ?? finalCandles[finalCandles.length - 1].close,
          },
          source: 'yahoo-live',
        };

        await saveStoredSeries(symbol, interval, {
          symbol,
          interval,
          source: 'yahoo-live',
          meta: data.meta,
          candles: finalCandles,
          updatedAtMs: Date.now(),
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        // Ağ geçici hata verirse kayıtlı canlı veriyi koru
        data = {
          candles: stored.candles,
          meta: stored.meta,
          source: 'yahoo-live',
          fallbackReason: `Artımlı güncelleme başarısız (${err?.message}); kayıtlı veri kullanılıyor.`,
        };
        syncMode = 'cached';
        fetchedBars = 0;
      }
    }
  } else {
    // 3) İlk defa çekiliyor: tam geçmişi indir ve diske kaydet
    try {
      const fresh = await fetchYahooCandles(symbol, interval, null);
      syncMode = 'full';
      fetchedBars = fresh.candles.length;
      data = fresh;

      await saveStoredSeries(symbol, interval, {
        symbol,
        interval,
        source: 'yahoo-live',
        meta: fresh.meta,
        candles: fresh.candles,
        updatedAtMs: Date.now(),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const fallbackCandles = stored?.candles?.length >= 40 ? stored.candles : generateFallbackCandles(symbol, interval);
      const known = ALL_KNOWN.get(symbol);
      syncMode = stored ? 'cached' : 'simulated';
      data = {
        candles: fallbackCandles,
        meta: stored?.meta || {
          currency: symbol.endsWith('.IS') ? 'TRY' : 'USD',
          exchangeName: 'US-SIM',
          shortName: known ? known.name : `${symbol} (Simülasyon)`,
          regularMarketPrice: fallbackCandles[fallbackCandles.length - 1].close,
          chartPreviousClose: fallbackCandles[fallbackCandles.length - 2]?.close,
        },
        source: stored?.source || 'simulated',
        fallbackReason: err?.message || 'Canlı veriye erişilemedi',
      };
    }
  }

// Tahtacı hesabı için 5 yıllık günlük mumlar; 5 yıl yoksa mevcut tüm geçmişi döndürür
const TAHTACI_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const tahtaciMemCache = new Map();
async function fetchTahtaciDailyCandles(symbol) {
  const cached = tahtaciMemCache.get(symbol);
  if (cached && Date.now() - cached.ts < TAHTACI_CACHE_TTL_MS) return cached.candles;
  const stored = await loadStoredSeries(symbol, '1d5y');
  if (
    stored &&
    stored.candles?.length >= 10 &&
    Date.now() - (stored.updatedAtMs || 0) < TAHTACI_CACHE_TTL_MS
  ) {
    const candles = collapseDailyCandles(stored.candles);
    tahtaciMemCache.set(symbol, { ts: stored.updatedAtMs || Date.now(), candles });
    return candles;
  }
  try {
    const fresh = await fetchYahooCandles(symbol, '1d', null, { yahooRange: '5y', bars: 1400 });
    const candles = collapseDailyCandles(fresh.candles);
    await saveStoredSeries(symbol, '1d5y', {
      symbol,
      interval: '1d5y',
      source: 'yahoo-live',
      meta: fresh.meta,
      candles,
      updatedAtMs: Date.now(),
      updatedAt: new Date().toISOString(),
    });
    tahtaciMemCache.set(symbol, { ts: Date.now(), candles });
    return candles;
  } catch {
    if (stored?.candles?.length) return collapseDailyCandles(stored.candles);
    return null;
  }
}

function computePerformance(candles) {
  const empty = { daily: null, monthly: null, threeMonth: null, sixMonth: null, yearly: null };
  if (!candles || candles.length < 2) return empty;
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  const day = 86400;
  const findAt = (daysBack) => {
    const target = last.time - daysBack * day;
    let found = null;
    for (const c of candles) {
      if (c.time <= target) found = c;
      else break;
    }
    if (!found) {
      const oldest = candles[0];
      // Yeterli geçmiş varsa (hedefin %85'ine ulaşıyorsa) en eski mumu kullan
      if (oldest && last.time - oldest.time >= daysBack * day * 0.85) found = oldest;
    }
    return found;
  };
  const pctFrom = (base) =>
    base && base !== last && base.close > 0
      ? Number((((last.close - base.close) / base.close) * 100).toFixed(2))
      : null;
  return {
    daily: prev && prev.close > 0 ? Number((((last.close - prev.close) / prev.close) * 100).toFixed(2)) : null,
    monthly: pctFrom(findAt(30)),
    threeMonth: pctFrom(findAt(90)),
    sixMonth: pctFrom(findAt(182)),
    yearly: pctFrom(findAt(365)),
  };
}

  // Günlük grafikte bir gün = tek mum (aynı gün güncellemeleri yeni mum eklemez)
  if (interval === '1d') data.candles = collapseDailyCandles(data.candles);

  const last = data.candles[data.candles.length - 1];
  const prev = data.candles[data.candles.length - 2] || last;
  const change = Number((last.close - prev.close).toFixed(2));
  const changePct = prev.close ? Number(((change / prev.close) * 100).toFixed(2)) : 0;

  const analysis = runQuantitativeAIAnalysis(symbol, interval, data.candles);
  const performance = computePerformance(data.candles);
  // Tahtacı tahmini 5 yıllık günlük mumlarla (yoksa mevcut tüm geçmişle) hesaplanır
  try {
    let dailyCandles = null;
    try {
      dailyCandles = await fetchTahtaciDailyCandles(symbol);
    } catch {
      // 5 yıllık veri alınamazsa mevcut günlük mumlar kullanılır
    }
    if (!dailyCandles || dailyCandles.length < 10) {
      let fallbackDaily = interval === '1d' ? data.candles : null;
      if (!fallbackDaily) {
        try {
          const daily = await getMarketData(symbol, '1d', false);
          if (daily?.candles?.length >= 10) fallbackDaily = daily.candles;
        } catch {
          // günlük veri alınamazsa mevcut mumlarla denenir
        }
      }
      dailyCandles = fallbackDaily || data.candles;
    }
    const floatShares = await getFloatShares(symbol);
    analysis.tahtaci = calculateTahtaciAccumulation(dailyCandles, { lookbackDays: 1825, floatShares });
  } catch {
    // tahtacı tahmini alınamazsa analiz yine de döner
  }

  const payload = {
    symbol,
    interval,
    source: data.source,
    fallbackReason: data.fallbackReason || null,
    syncInfo: {
      mode: syncMode, // 'full' | 'incremental' | 'cached' | 'simulated'
      fetchedBars,
      totalBars: data.candles.length,
      lastCandleTime: last.time,
      updatedAt: new Date().toISOString(),
    },
    meta: {
      ...data.meta,
      price: last.close,
      prevClose: prev.close,
      change,
      changePct,
      high24: Math.max(...data.candles.slice(-20).map((c) => c.high)),
      low24: Math.min(...data.candles.slice(-20).map((c) => c.low)),
    },
    candles: data.candles,
    analysis,
    performance,
  };

  memCache.set(cacheKey, { ts: Date.now(), payload });
  return payload;
}

// Endpoint: İzleme listesi & AI Tarayıcı (kategori bazlı)
app.get('/api/watchlist', async (req, res) => {
  try {
    const interval = INTERVAL_CONFIG[req.query.interval] ? req.query.interval : '1d';
    const group = VALID_GROUPS.includes(req.query.group) ? req.query.group : 'stocks';
    const allSourceItems = await getGroupItems(group);
    const { offset, limit } = parseChunkRange(req.query, allSourceItems.length);
    const sourceItems = allSourceItems.slice(offset, offset + limit);
    // BIST 500: 500 sembolün tamamı için hızlı tarama (hacim + momentum + yön tahmini)
    if (group === 'bist500') {
      const cacheKey = `bist500-watch:${interval}:${offset}:${limit}`;
      const cached = volumeScanCache.get(cacheKey);
      let rows;
      if (cached && Date.now() - cached.ts < 180_000) {
        rows = cached.payload;
      } else {
        rows = await scanVolumeSurge(sourceItems, interval);
        volumeScanCache.set(cacheKey, { ts: Date.now(), payload: rows });
      }
      const bySymbol = new Map(rows.map((r) => [r.symbol, r]));
      const items = sourceItems.map((item) => {
        const r = bySymbol.get(item.symbol);
        if (!r) {
          return {
            symbol: item.symbol,
            name: item.name,
            sector: item.sector,
            price: 0,
            changePct: 0,
            direction: 'NÖTR',
            confidence: 0,
            score: 0,
            rsi: 50,
            source: 'catalog',
            catalog: true,
          };
        }
        const score =
          r.direction === 'LONG' ? Math.round(r.confidence) : r.direction === 'SHORT' ? -Math.round(r.confidence) : 0;
        return {
          symbol: item.symbol,
          name: item.name,
          sector: item.sector,
          price: r.price,
          changePct: r.changePct,
          direction: r.direction,
          confidence: r.confidence,
          score,
          rsi: r.rsi,
          source: 'yahoo-live',
        };
      });
      return res.json({
        interval,
        group,
        total: allSourceItems.length,
        offset,
        limit,
        items,
        updatedAt: new Date().toISOString(),
      });
    }
    const items = await mapLimit(sourceItems, 8, async (item) => {
      try {
        const data = await getMarketData(item.symbol, interval);
        return {
          symbol: item.symbol,
          name: item.name,
          sector: item.sector,
          price: data.meta.price,
          changePct: data.meta.changePct,
          direction: data.analysis.direction,
          confidence: data.analysis.confidence,
          score: data.analysis.score,
          rsi: data.analysis.rsi,
          source: data.source,
        };
      } catch {
        return {
          symbol: item.symbol,
          name: item.name,
          sector: item.sector,
          price: item.basePrice,
          changePct: 0,
          direction: 'NÖTR',
          confidence: 50,
          score: 0,
          rsi: 50,
          source: 'simulated',
        };
      }
    });
    res.json({
      interval,
      group,
      total: allSourceItems.length,
      offset,
      limit,
      items,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Endpoint: Hacim artışı tarayıcısı (BIST + yabancı piyasalar)
const volumeScanCache = new Map();

async function scanVolumeSurge(symbols, interval) {
  const cfg = INTERVAL_CONFIG[interval] || INTERVAL_CONFIG['1d'];
  const nowSec = Math.floor(Date.now() / 1000);
  const sinceSec = nowSec - cfg.stepSec * 48;

  const rows = await mapLimit(symbols, 10, async (item) => {
    try {
      const delta = await fetchYahooCandles(item.symbol, interval, sinceSec);
      const candles = delta.candles;
      if (!candles || candles.length < 32) return null;
      const metrics = analyzeVolumeSurgeMetrics(candles);
      if (!metrics) return null;
      return {
        ...metrics,
        symbol: item.symbol,
        name: item.name,
        sector: item.sector,
        market: item.symbol.endsWith('.IS') ? 'BIST' : 'YABANCI',
      };
    } catch {
      return null;
    }
  });
  return rows.filter(Boolean);
}

async function getVolumeSurgeScan(marketRaw, intervalRaw, query = {}) {
  const interval = INTERVAL_CONFIG[intervalRaw] ? intervalRaw : '1d';
  const VALID_MARKETS = [
    'bist30',
    'bist100',
    'bist500',
    'bist',
    'stocks',
    'etf',
    'commodities',
    'indices',
    'rates',
    'forex',
    'crypto',
    'global',
    'custom',
    'all',
  ];
  const market = VALID_MARKETS.includes(marketRaw) ? marketRaw : 'bist30';

  const bistDir = await getBistDirectory(SYMBOL_GROUPS.bist);
  let pool;
  if (market === 'bist30') pool = bistDir.groups.xu030;
  else if (market === 'bist100') pool = withoutSymbols(bistDir.groups.xu100, bistDir.groups.xu030);
  else if (market === 'bist500') pool = withoutSymbols(bistDir.groups.xu500, [...(bistDir.groups.xu100 || []), ...(bistDir.groups.xu030 || [])]);
  else if (market === 'bist') pool = bistDir.groups.all;
  else if (market === 'global') pool = [...SYMBOL_GROUPS.stocks, ...SYMBOL_GROUPS.global];
  else if (market === 'custom') pool = await loadCustomWatchlist();
  else if (market === 'crypto') pool = await getCryptoDirectory();
  else if (market === 'all') pool = [...bistDir.groups.all, ...SYMBOL_GROUPS.stocks, ...SYMBOL_GROUPS.global];
  else pool = SYMBOL_GROUPS[market] || SYMBOL_GROUPS.stocks;

  // Aynı sembol iki kez gelmesin
  const seen = new Set();
  const uniquePool = pool.filter((it) => (seen.has(it.symbol) ? false : (seen.add(it.symbol), true)));
  const { offset, limit } = parseChunkRange(query, uniquePool.length);
  const cacheKey = `${market}:${interval}:${offset}:${limit}`;
  const cached = volumeScanCache.get(cacheKey);
  if (query.refresh !== '1' && cached && Date.now() - cached.ts < 180_000) return cached.payload;
  const slice = uniquePool.slice(offset, offset + limit);

  const all = await scanVolumeSurge(slice, interval);
  const surges = all
    .filter((it) => it.volRatio >= 1.2 && it.volume > 0)
    .sort((a, b) => {
      if (b.volRatio !== a.volRatio) return b.volRatio - a.volRatio;
      return b.force - a.force;
    });

  const payload = {
    market,
    interval,
    total: uniquePool.length,
    offset,
    limit,
    scanned: slice.length,
    surges,
    updatedAt: new Date().toISOString(),
  };
  volumeScanCache.set(cacheKey, { ts: Date.now(), payload });
  return payload;
}

app.get('/api/volume-surge', async (req, res) => {
  try {
    const data = await getVolumeSurgeScan(req.query.market, req.query.interval, req.query);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// EMA Pro v2 taraması (tatrama.txt): tüm piyasaları tarar, AL/SAT/STOP/POZİSYON listeler
const emaProScanCache = new Map();
const EMA_PRO_MARKETS = [
  'all',
  'bist30',
  'bist100',
  'bist500',
  'bist',
  'stocks',
  'etf',
  'global',
  'crypto',
  'custom',
  ...Object.keys(SYMBOL_GROUPS),
];

async function getEmaProScanPool(marketRaw) {
  const market = EMA_PRO_MARKETS.includes(marketRaw) ? marketRaw : 'all';
  const bistDir = await getBistDirectory(SYMBOL_GROUPS.bist);
  const crypto = (await getCryptoDirectory()).map((it) => ({ ...it, market: 'KRİPTO' }));
  let pool;
  if (market === 'all') pool = [...bistDir.groups.all, ...WATCHLIST, ...crypto];
  else if (market === 'bist30') pool = bistDir.groups.xu030;
  else if (market === 'bist100') pool = bistDir.groups.xu100;
  else if (market === 'bist500') pool = bistDir.groups.xu500;
  else if (market === 'bist') pool = bistDir.groups.all;
  else if (market === 'global') pool = [...SYMBOL_GROUPS.stocks, ...SYMBOL_GROUPS.global];
  else if (market === 'crypto') pool = crypto;
  else if (market === 'custom') pool = await loadCustomWatchlist();
  else pool = SYMBOL_GROUPS[market] || SYMBOL_GROUPS.stocks;

  const seen = new Set();
  const unique = pool.filter((it) => (seen.has(it.symbol) ? false : (seen.add(it.symbol), true)));
  return { market, unique };
}

function parseChunkRange(query, poolLength) {
  const limitRaw = Number(query.limit);
  const offsetRaw = Number(query.offset);
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(Math.floor(limitRaw), 40) : poolLength;
  const offset = Number.isFinite(offsetRaw) && offsetRaw > 0 ? Math.floor(offsetRaw) : 0;
  return { offset, limit };
}

app.get('/api/tarama/ema-pro', async (req, res) => {
  try {
    const { market, unique } = await getEmaProScanPool(req.query.market || 'all');
    const force = req.query.refresh === '1';
    const { offset, limit } = parseChunkRange(req.query, unique.length);
    const slice = unique.slice(offset, offset + limit);
    const cacheKey = `ema-pro:${market}:${offset}:${limit}`;
    const cached = emaProScanCache.get(cacheKey);
    if (!force && cached && Date.now() - cached.ts < 180_000) {
      return res.json(cached.payload);
    }
    const rows = await scanEmaProPool(slice, fetchYahooCandles);
    const payload = {
      market,
      interval: '1d',
      total: unique.length,
      offset,
      limit,
      scanned: slice.length,
      analyzed: rows.length,
      rows: sortEmaProRows(rows),
      updatedAt: new Date().toISOString(),
    };
    emaProScanCache.set(cacheKey, { ts: Date.now(), payload });
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Hacim Patlaması ve Dip Taraması: piyasa seçimi (Tüm Piyasalar, BIST Tümü, BIST 30...) + Dip için BIST 16 grup
const TARAMA_MARKETS = ['all', 'bist', 'bist30', 'bist100', 'bist500', 'stocks', 'etf', 'global', 'crypto', 'commodities', 'custom'];

async function getBistTaramaPool(groupRaw, useGroup = false, marketRaw = 'bist') {
  const market = TARAMA_MARKETS.includes(marketRaw) ? marketRaw : 'bist';
  let bistDir = { groups: {} };
  try {
    bistDir = await getBistDirectory(SYMBOL_GROUPS.bist);
  } catch {
    // dizin alınamazsa BIST_GROUPS listesi kullanılır
  }
  if (market === 'bist') {
    const raw = String(groupRaw || 'all');
    const idx = useGroup && /^([1-9]|1[0-6])$/.test(raw) ? Number(raw) - 1 : -1;
    const codes = idx >= 0 && idx < BIST_GROUPS.length ? BIST_GROUPS[idx] : BIST_GROUPS.flat();
    const group = idx >= 0 ? String(idx + 1) : 'all';
    const nameByCode = new Map((bistDir.groups?.all || []).map((it) => [it.symbol.replace(/\.IS$/, ''), it.name]));
    const items = codes.map((code) => ({
      symbol: `${code}.IS`,
      name: nameByCode.get(code) || code,
      market: 'BIST',
    }));
    return { market, group: useGroup ? group : 'all', items };
  }
  let pool;
  if (market === 'all') {
    const crypto = (await getCryptoDirectory()).map((it) => ({ ...it, market: 'KRİPTO' }));
    pool = [...(bistDir.groups?.all || []), ...WATCHLIST, ...crypto];
  } else if (market === 'bist30') pool = bistDir.groups?.xu030 || [];
  else if (market === 'bist100') pool = bistDir.groups?.xu100 || [];
  else if (market === 'bist500') pool = bistDir.groups?.xu500 || [];
  else if (market === 'global') pool = [...SYMBOL_GROUPS.stocks, ...SYMBOL_GROUPS.global];
  else if (market === 'crypto') pool = (await getCryptoDirectory()).map((it) => ({ ...it, market: 'KRİPTO' }));
  else if (market === 'custom') pool = await loadCustomWatchlist();
  else pool = SYMBOL_GROUPS[market] || SYMBOL_GROUPS.stocks;
  const seen = new Set();
  const items = pool.filter((it) => (seen.has(it.symbol) ? false : (seen.add(it.symbol), true)));
  return { market, group: 'all', items };
}

async function getBistTaramaScan(kind, groupRaw, force = false, query = {}) {
  // Hacim Patlaması grup seçmez; tüm BIST'i tek seferde tarar. Dip için grup seçilebilir.
  const { market, group, items } = await getBistTaramaPool(groupRaw, kind === 'dip', query.market || 'all');
  const { offset, limit } = parseChunkRange(query, items.length);
  const slice = items.slice(offset, offset + limit);
  const cacheKey = `${kind}:${market}:${group}:${offset}:${limit}`;
  const cached = emaProScanCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.ts < 180_000) return cached.payload;
  // Hacim Patlaması tüm sonuçları döndürür; ALIM / SATIŞ patlamaları arayüzde filtrelenir.
  const rows = (await scanTaramaPool(slice, fetchYahooCandles, kind)).filter(
    (r) => !(kind === 'hacim' && r.symbol === 'DUNYH.IS')
  );
  const payload = {
    scan: kind,
    market,
    group,
    interval: '1d',
    total: items.length,
    offset,
    limit,
    scanned: slice.length,
    found: rows.length,
    rows: sortByVolRatio(rows),
    updatedAt: new Date().toISOString(),
  };
  emaProScanCache.set(cacheKey, { ts: Date.now(), payload });
  return payload;
}

app.get('/api/tarama/hacim', async (req, res) => {
  try {
    const data = await getBistTaramaScan('hacim', req.query.group, req.query.refresh === '1', req.query);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/tarama/dip', async (req, res) => {
  try {
    const data = await getBistTaramaScan('dip', req.query.group, req.query.refresh === '1', req.query);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Endpoint: Tüm ABD hisse + ETF dizininde arama (watchlist arama kutusu)
app.get('/api/symbols/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ q, results: [], total: 0 });
    const [usResults, bistResults] = await Promise.all([
      searchSymbolDirectory(q, 40, WATCHLIST),
      searchBistDirectory(q, 15, SYMBOL_GROUPS.bist),
    ]);
    const seen = new Set();
    const merged = [];
    for (const r of [...bistResults, ...usResults]) {
      if (seen.has(r.symbol)) continue;
      seen.add(r.symbol);
      merged.push(r);
      if (merged.length >= 40) break;
    }
    res.json({ q, results: merged, total: merged.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Endpoint: Tam ABD hisse + ETF dizin sayısı
app.get('/api/symbols/stats', async (_req, res) => {
  try {
    const dir = await getSymbolDirectory(WATCHLIST);
    const etfs = dir.filter((d) => d.type === 'ETF').length;
    res.json({ total: dir.length, stocks: dir.length - etfs, etfs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Endpoint: Özel takip listesi içeriğini getir
app.get('/api/watchlist/custom', async (req, res) => {
  try {
    res.json({ items: await loadCustomWatchlist() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Endpoint: Özel takip listesine sembol ekle
app.post('/api/watchlist/custom', async (req, res) => {
  try {
    const rawSymbol = String(req.body?.symbol || '').toUpperCase().replace(/[^A-Z0-9.\-^=]/g, '');
    if (!rawSymbol) return res.status(400).json({ error: 'Geçersiz sembol' });
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    const existing = await loadCustomWatchlist();
    if (existing.some((it) => it.symbol === rawSymbol)) {
      return res.json({ ok: true, added: false, items: existing });
    }
    const known = ALL_KNOWN.get(rawSymbol);
    const next = [
      ...existing,
      {
        symbol: rawSymbol,
        name: rawName || known?.name || rawSymbol,
        sector: known?.sector || 'Takip Listem',
        basePrice: known?.basePrice || 100,
      },
    ];
    await saveCustomWatchlist(next);
    res.json({ ok: true, added: true, items: next });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Endpoint: Özel takip listesinden sembol çıkar
app.delete('/api/watchlist/custom/:symbol', async (req, res) => {
  try {
    const rawSymbol = String(req.params.symbol || '').toUpperCase().replace(/[^A-Z0-9.\-^=]/g, '');
    const existing = await loadCustomWatchlist();
    const next = existing.filter((it) => it.symbol !== rawSymbol);
    await saveCustomWatchlist(next);
    res.json({ ok: true, items: next });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Endpoint: Yahoo Finance canlı sembol arama
app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 1) return res.json({ quotes: [] });
  const isTurkish = /\.IS$/i.test(q) || /bist|istanbul|türk|turk/i.test(q);

  try {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0&enableFuzzyQuery=false`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const apiRes = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
      });
      if (!apiRes.ok) throw new Error(`HTTP ${apiRes.status}`);
      const json = await apiRes.json();
      const US_EXCHANGES = [
        'NASDAQ', 'NYSE', 'NYSEArca', 'NYSE American', 'BATS', 'CBOE', 'OTC',
        'OTC Markets', 'OTCQB', 'OTC Pink', 'NasdaqGS', 'NasdaqGM', 'NasdaqCM', 'Cboe US',
      ];
      const quotes = (json?.quotes || [])
        .filter((it) => {
          if (!it.symbol) return false;
          if (!['EQUITY', 'ETF', 'INDEX', 'FUTURE'].includes(it.quoteType)) return false;
          if (it.quoteType === 'INDEX' || it.quoteType === 'FUTURE') return true;
          const ex = String(it.exchDisp || it.exchange || '').toUpperCase();
          if (ex.includes('IST') || ex.includes('ISTANBUL') || /\.IS$/i.test(it.symbol)) return true;
          if (isTurkish) return true;
          return US_EXCHANGES.some((u) => ex.includes(u.toUpperCase()));
        })
        .slice(0, 8)
        .map((it) => ({
          symbol: it.symbol,
          name: it.shortname || it.longname || it.symbol,
          exchange: it.exchDisp || it.exchange || 'US',
          type: it.quoteType,
        }));
      return res.json({ quotes, source: 'yahoo-live' });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    const upper = q.toUpperCase();
    const localMatches = WATCHLIST.filter(
      (w) => w.symbol.includes(upper) || w.name.toUpperCase().includes(upper)
    ).map((w) => ({
      symbol: w.symbol,
      name: w.name,
      exchange: 'US',
      type: 'EQUITY',
    }));
    return res.json({ quotes: localMatches, source: 'local' });
  }
});

// Endpoint: Tekil hisse grafik + teknik analiz + AI tahmini
app.get('/api/market', async (req, res) => {
  try {
    const symbol = req.query.symbol || 'NVDA';
    const interval = req.query.interval || '1d';
    const forceRefresh = req.query.refresh === '1';
    const data = await getMarketData(symbol, interval, forceRefresh);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Endpoint: Opsiyonel Gemini LLM derin yorumu
app.post('/api/ai-explain', async (req, res) => {
  const { symbol, interval, analysis, apiKey } = req.body || {};
  const key = (apiKey || process.env.GEMINI_API_KEY || '').trim();

  if (!key) {
    return res.status(400).json({
      error:
        'Gemini API anahtarı girilmedi. Sağ paneldeki AI Ayarları bölümünden anahtar ekleyerek gerçek LLM yorumu alabilirsiniz. Yerleşik kantitatif AI motoru anahtarsız çalışmaya devam eder.',
    });
  }

  try {
    const prompt = `Sen kıdemli bir ABD borsası teknik analist ve kantitatif trader'sın. Aşağıdaki göstergelere göre Türkçe, kısa, net ve yapılandırılmış bir işlem değerlendirmesi yaz (en fazla 6 madde / kısa paragraf). Yatırım tavsiyesi olmadığını belirt.

Hisse: ${symbol} | Zaman Dilimi: ${interval}
AI Kantitatif Karar: ${analysis?.direction} (Güven: %${analysis?.confidence}, Skor: ${analysis?.score}/100)
Fiyat: $${analysis?.price} | Rejim: ${analysis?.regime}
ATR(14): $${analysis?.atr} (%${analysis?.atrPct}) | RSI(14): ${analysis?.rsi}
MACD: ${JSON.stringify(analysis?.macd)}
İşlem Planı: Giriş $${analysis?.plan?.entry}, Stop-Loss $${analysis?.plan?.stopLoss}, TP1 $${analysis?.plan?.tp1}, TP2 $${analysis?.plan?.tp2}, R:R 1:${analysis?.plan?.riskReward}
Destekler: ${JSON.stringify(analysis?.supports)}
Dirençler: ${JSON.stringify(analysis?.resistances)}
Gösterge Özeti: ${(analysis?.signals || []).map((s) => `${s.name}=${s.value}(${s.signal})`).join(', ')}

Şunları içer:
1. Ana trend ve momentum özeti
2. Neden ${analysis?.direction} senaryosu öne çıkıyor (veya neden beklenmeli)
3. Kritik geçersiz kılma (invalidation) seviyesi ve risk yönetimi notu.`;

    const apiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.35, maxOutputTokens: 600 },
        }),
      }
    );

    if (!apiRes.ok) {
      const errText = await apiRes.text();
      return res.status(apiRes.status).json({ error: `Gemini API hatası: ${errText.slice(0, 240)}` });
    }

    const json = await apiRes.json();
    const text =
      json?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('\n') ||
      'Yanıt üretilemedi.';
    res.json({ text, model: 'gemini-2.0-flash', generatedAt: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Production build varsa statik sun
const distPath = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`FinHub AI API server running at http://localhost:${PORT}`);
});
