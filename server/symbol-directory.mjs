/**
 * Tüm ABD borsalarında işlem gören hisse ve ETF listesi.
 * Kaynaklar:
 *  - SEC company_tickers.json  -> tüm ABD halka açık şirketleri (hisse)
 *  - wickline us-etfs.json     -> tüm ABD ETF'leri (kod + ad)
 * 24 saat diske önbelleklenir; ağ hatasında son kayıt veya küratörlü yedek kullanılır.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(__dirname, 'cache');
const CACHE_FILE = path.join(CACHE_DIR, 'symbol-directory.json');
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const SEC_UA = 'AlphaSightUS/1.0 (local stock research terminal)';

let mem = null;
let loadingPromise = null;

async function fetchJson(url, headers, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function cleanSymbol(raw) {
  const symbol = String(raw || '').trim().toUpperCase();
  if (!symbol) return '';
  if (!/^[A-Z0-9.\-]{1,10}$/.test(symbol)) return '';
  return symbol;
}

async function fetchSecStocks() {
  const json = await fetchJson(
    'https://www.sec.gov/files/company_tickers.json',
    { 'User-Agent': SEC_UA, Accept: 'application/json' },
    20000
  );
  const rows = Object.values(json || {});
  const out = [];
  for (const row of rows) {
    const symbol = cleanSymbol(row?.ticker);
    const name = String(row?.title || '').trim();
    if (!symbol || !name) continue;
    out.push({ symbol, name, exchange: 'US', type: 'STOCK' });
  }
  return out;
}

async function fetchGithubEtfs() {
  const json = await fetchJson(
    'https://raw.githubusercontent.com/keptaduona/wickline/main/public/data/us-etfs.json',
    { 'User-Agent': UA, Accept: 'application/json' },
    20000
  );
  if (!Array.isArray(json)) throw new Error('ETF listesi beklenen formatta değil');
  const out = [];
  for (const row of json) {
    const symbol = cleanSymbol(row?.s);
    const name = String(row?.n || '').trim();
    if (!symbol || !name) continue;
    out.push({ symbol, name, exchange: 'US', type: 'ETF' });
  }
  return out;
}

function readCache() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'));
    if (!Array.isArray(parsed?.symbols) || !parsed.symbols.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(symbols) {
  try {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    const tmp = `${CACHE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ updatedAtMs: Date.now(), symbols }), 'utf-8');
    fs.renameSync(tmp, CACHE_FILE);
  } catch {
    // ignore
  }
}

export async function getSymbolDirectory(fallbackSymbols = []) {
  if (mem) return mem;
  const cached = readCache();
  if (cached && Date.now() - (cached.updatedAtMs || 0) < CACHE_TTL_MS) {
    mem = cached.symbols;
    return mem;
  }
  if (!loadingPromise) {
    loadingPromise = (async () => {
      // İki kaynak ayrı ayrı denenir; biri başarısız olsa da diğeri kullanılır.
      const [stocksRes, etfsRes] = await Promise.allSettled([
        fetchSecStocks(),
        fetchGithubEtfs(),
      ]);
      const merged = [];
      const seen = new Set();
      const addAll = (list) => {
        for (const row of list || []) {
          if (seen.has(row.symbol)) continue;
          seen.add(row.symbol);
          merged.push(row);
        }
      };
      if (stocksRes.status === 'fulfilled') addAll(stocksRes.value);
      if (etfsRes.status === 'fulfilled') addAll(etfsRes.value);

      if (merged.length > 500) {
        writeCache(merged);
        return merged;
      }

      const stale = readCache();
      if (stale) return stale.symbols;

      // Son çare: yerel katalog (küratörlü liste)
      const fallback = fallbackSymbols.map((it) => ({
        symbol: it.symbol,
        name: it.name,
        exchange: 'US',
        type: it.sector?.includes('ETF') ? 'ETF' : 'STOCK',
      }));
      return fallback;
    })();
  }
  try {
    mem = await loadingPromise;
    if (mem && mem.length > 0) return mem;
  } catch {
    // ignore
  } finally {
    loadingPromise = null;
  }
  return fallbackSymbols;
}

export async function searchSymbolDirectory(query, limit = 40, fallbackSymbols = []) {
  const q = String(query || '').trim().toUpperCase();
  if (!q) return [];
  const dir = await getSymbolDirectory(fallbackSymbols);
  const exact = [];
  const prefix = [];
  const contains = [];
  const wordStart = [];
  for (const row of dir) {
    const sym = row.symbol;
    const upperName = row.name.toUpperCase();
    if (sym === q) exact.push(row);
    else if (sym.startsWith(q)) prefix.push(row);
    else if (sym.includes(q)) contains.push(row);
    else if (upperName.includes(q)) {
      if (upperName.split(/[\s,.\-()]+/).some((w) => w.startsWith(q))) wordStart.push(row);
      else contains.push(row);
    }
    if (exact.length + prefix.length + contains.length + wordStart.length > 4000) break;
  }
  return [...exact, ...prefix, ...wordStart, ...contains].slice(0, limit);
}
