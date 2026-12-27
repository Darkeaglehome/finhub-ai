import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(__dirname, 'cache');
const CACHE_FILE = path.join(CACHE_DIR, 'crypto-directory.json');
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 saat
const PAGES = 1; // CoinGecko piyasa değeri sırasına göre ilk 250 coin

// CoinGecko erişilemezse kullanılacak yedek liste
const FALLBACK_COINS = [
  { symbol: 'BTC-USD', name: 'Bitcoin', sector: 'Kripto', basePrice: 50000 },
  { symbol: 'ETH-USD', name: 'Ethereum', sector: 'Kripto', basePrice: 2500 },
  { symbol: 'USDT-USD', name: 'Tether', sector: 'Kripto', basePrice: 1 },
  { symbol: 'BNB-USD', name: 'BNB', sector: 'Kripto', basePrice: 600 },
  { symbol: 'SOL-USD', name: 'Solana', sector: 'Kripto', basePrice: 180 },
  { symbol: 'XRP-USD', name: 'XRP', sector: 'Kripto', basePrice: 2.2 },
  { symbol: 'USDC-USD', name: 'USD Coin', sector: 'Kripto', basePrice: 1 },
  { symbol: 'ADA-USD', name: 'Cardano', sector: 'Kripto', basePrice: 0.9 },
  { symbol: 'DOGE-USD', name: 'Dogecoin', sector: 'Kripto', basePrice: 0.3 },
  { symbol: 'TRX-USD', name: 'TRON', sector: 'Kripto', basePrice: 0.25 },
  { symbol: 'AVAX-USD', name: 'Avalanche', sector: 'Kripto', basePrice: 35 },
  { symbol: 'LINK-USD', name: 'Chainlink', sector: 'Kripto', basePrice: 22 },
  { symbol: 'DOT-USD', name: 'Polkadot', sector: 'Kripto', basePrice: 7 },
  { symbol: 'LTC-USD', name: 'Litecoin', sector: 'Kripto', basePrice: 100 },
  { symbol: 'BCH-USD', name: 'Bitcoin Cash', sector: 'Kripto', basePrice: 450 },
  { symbol: 'XLM-USD', name: 'Stellar', sector: 'Kripto', basePrice: 0.4 },
  { symbol: 'ATOM-USD', name: 'Cosmos', sector: 'Kripto', basePrice: 8 },
  { symbol: 'UNI-USD', name: 'Uniswap', sector: 'Kripto', basePrice: 12 },
  { symbol: 'ETC-USD', name: 'Ethereum Classic', sector: 'Kripto', basePrice: 28 },
  { symbol: 'FIL-USD', name: 'Filecoin', sector: 'Kripto', basePrice: 5 },
];

let memCache = null;
let inflight = null;

function readDiskCache() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'));
    if (!Array.isArray(parsed?.items) || parsed.items.length === 0) return null;
    if (Date.now() - (parsed.ts || 0) > CACHE_TTL_MS) return null;
    return parsed.items;
  } catch {
    return null;
  }
}

function saveDiskCache(items) {
  try {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify({ ts: Date.now(), items }), 'utf-8');
  } catch {
    // ignore write errors
  }
}

async function fetchCoinGeckoCoins() {
  const out = [];
  const seen = new Set();
  for (let page = 1; page <= PAGES; page++) {
    const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=${page}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status}`);
      const arr = await res.json();
      if (!Array.isArray(arr)) throw new Error('CoinGecko boş veri');
      for (const c of arr) {
        const rawSym = String(c?.symbol || '').trim().toUpperCase();
        if (!/^[A-Z0-9]{1,10}$/.test(rawSym)) continue;
        const yahooSym = `${rawSym}-USD`;
        if (seen.has(yahooSym)) continue;
        seen.add(yahooSym);
        const price = Number.isFinite(c?.current_price) && c.current_price > 0 ? c.current_price : 1;
        out.push({
          symbol: yahooSym,
          name: String(c?.name || rawSym).trim(),
          sector: 'Kripto',
          basePrice: price,
        });
      }
    } catch {
      // sayfa alınamadı; yedek listeye düşülecek
    } finally {
      clearTimeout(timer);
    }
  }
  if (out.length === 0) throw new Error('CoinGecko listesi alınamadı');
  return out;
}

export async function getCryptoDirectory() {
  if (memCache && Date.now() - memCache.ts < CACHE_TTL_MS) return memCache.items;
  const disk = readDiskCache();
  if (disk) {
    memCache = { ts: Date.now(), items: disk };
    return disk;
  }
  if (!inflight) {
    inflight = fetchCoinGeckoCoins()
      .then((items) => {
        memCache = { ts: Date.now(), items };
        saveDiskCache(items);
        return items;
      })
      .catch(() => {
        memCache = { ts: Date.now() - CACHE_TTL_MS + 10 * 60 * 1000, items: FALLBACK_COINS };
        return FALLBACK_COINS;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}
