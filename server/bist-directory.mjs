/**
 * Borsa İstanbul resmi endeks bileşen listeleri.
 * Kaynak: https://www.borsaistanbul.com/datum/hisse_endeks_ds.csv
 * İçerik: XU030 (BIST 30), XU100 (BIST 100), XU500 (BIST 500), XUTUM (Tüm BIST)
 * 24 saat diske önbelleklenir; hata durumunda son kayıt veya küratörlü liste kullanılır.
 */
import { readJsonFile, writeJsonFile } from './storage.mjs';

const CACHE_FILE = 'finhub-cache/bist-directory.json';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const SOURCE_URL = 'https://www.borsaistanbul.com/datum/hisse_endeks_ds.csv';

let mem = null;
let loadingPromise = null;

async function readCache() {
  const parsed = await readJsonFile(CACHE_FILE);
  if (!parsed?.groups?.xu100?.length) return null;
  // Eski önbellekte kalabilen DUNYH kaydını temizle.
  for (const key of Object.keys(parsed.groups)) {
    if (Array.isArray(parsed.groups[key])) {
      parsed.groups[key] = parsed.groups[key].filter((it) => it.symbol !== 'DUNYH.IS');
    }
  }
  return parsed;
}

async function writeCache(data) {
  await writeJsonFile(CACHE_FILE, data);
}

async function fetchBistCsv() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(SOURCE_URL, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/csv,text/plain,*/*',
      },
    });
    if (!res.ok) throw new Error(`BIST CSV HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function cleanCode(raw) {
  // "AEFES.E" -> "AEFES"
  const code = String(raw || '').trim().toUpperCase().replace(/\.E$/, '');
  if (!/^[A-Z0-9]{2,8}$/.test(code)) return '';
  return code;
}

function parseBistCsv(text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const byIndex = {};
  const names = new Map();
  for (const line of lines) {
    const cols = line.split(';');
    if (cols.length < 4) continue;
    const code = cleanCode(cols[0]);
    const name = String(cols[1] || '').trim();
    const indexCode = String(cols[2] || '').trim().toUpperCase();
    if (!code || !indexCode) continue;
    if (name && !names.has(code)) names.set(code, name);
    if (!byIndex[indexCode]) byIndex[indexCode] = new Set();
    byIndex[indexCode].add(code);
  }
  // DUNYH verisi hatalı olduğu için tüm listelerden çıkarılır.
  const EXCLUDED_CODES = new Set(['DUNYH']);
  const toList = (codes, sector) =>
    Array.from(codes || [])
      .filter((code) => !EXCLUDED_CODES.has(code))
      .sort()
      .map((code) => ({
        symbol: `${code}.IS`,
        name: names.get(code) || code,
        sector,
        basePrice: 50,
      }));
  return {
    updatedAtMs: Date.now(),
    groups: {
      xu030: toList(byIndex.XU030, 'BIST 30'),
      xu100: toList(byIndex.XU100, 'BIST 100'),
      xu500: toList(byIndex.XU500, 'BIST 500'),
      all: toList(byIndex.XUTUM || byIndex.XU500 || byIndex.XU100, 'BIST'),
    },
  };
}

export async function getBistDirectory(fallbackList = []) {
  if (mem) return mem;
  const cached = await readCache();
  if (cached && Date.now() - (cached.updatedAtMs || 0) < CACHE_TTL_MS) {
    mem = cached;
    return mem;
  }
  if (!loadingPromise) {
    loadingPromise = (async () => {
      try {
        const text = await fetchBistCsv();
        const data = parseBistCsv(text);
        if (data.groups.xu100.length >= 80 && data.groups.xu030.length >= 25) {
          await writeCache(data);
          return data;
        }
        throw new Error('BIST listeleri beklenen boyutta değil');
      } catch {
        const stale = await readCache();
        if (stale) return stale;
        // Son çare: yerel küratörlü liste
        const fb = fallbackList.map((it) => ({ ...it }));
        return {
          updatedAtMs: Date.now(),
          groups: {
            xu030: fb.slice(0, 30),
            xu100: fb,
            xu500: fb,
            all: fb,
          },
        };
      } finally {
        loadingPromise = null;
      }
    })();
  }
  try {
    mem = await loadingPromise;
    if (mem) return mem;
  } catch {
    // ignore
  }
  return { groups: { xu030: fallbackList, xu100: fallbackList, xu500: fallbackList, all: fallbackList } };
}

export async function searchBistDirectory(query, limit = 30, fallbackList = []) {
  const q = String(query || '').trim().toUpperCase();
  if (!q) return [];
  const dir = await getBistDirectory(fallbackList);
  const list = dir.groups.all || [];
  const exact = [];
  const prefix = [];
  const contains = [];
  for (const row of list) {
    const bare = row.symbol.replace(/\.IS$/, '');
    const name = String(row.name || '').toUpperCase();
    if (bare === q) exact.push(row);
    else if (bare.startsWith(q)) prefix.push(row);
    else if (bare.includes(q) || name.includes(q)) contains.push(row);
  }
  return [...exact, ...prefix, ...contains]
    .slice(0, limit)
    .map((row) => ({
      symbol: row.symbol,
      name: row.name,
      exchange: 'BIST',
      type: 'STOCK',
    }));
}
