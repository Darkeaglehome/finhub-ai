/**
 * Tarama API'sini parçalara bölerek çağırır ve sonuçları birleştirir.
 * Cloudflare Worker tek istekte sınırlı sayıda dış istek yapabildiği için
 * tüm havuz tek seferde taranamaz; her parça ayrı istekle alınır.
 */

export interface ChunkedScanOptions<T> {
  /** Örn. '/api/tarama/hacim' */
  url: string;
  /** Sorgu parametresi adı: 'group' veya 'market' */
  param: string;
  value: string;
  /** Ek sorgu parametreleri (ör. market) */
  extraParams?: Record<string, string>;
  refresh?: boolean;
  /** Yanıttaki liste alanı; varsayılan 'rows' (ör. hacim artışı için 'surges') */
  rowsKey?: string;
  chunkSize?: number;
  concurrency?: number;
  sort: (rows: T[]) => T[];
  onProgress?: (info: { done: number; total: number; rows: T[] }) => void;
}

export interface ChunkedScanResult<T> {
  rows: T[];
  scanned: number;
  analyzed: number;
  total: number;
  failed: number;
  updatedAt: string | null;
}

interface ChunkPayload {
  total?: number;
  scanned?: number;
  analyzed?: number;
  updatedAt?: string;
  error?: string;
  [key: string]: unknown;
}

async function requestChunk(url: string): Promise<ChunkPayload> {
  const res = await fetch(url);
  let j: ChunkPayload = {};
  try {
    j = (await res.json()) as ChunkPayload;
  } catch {
    // gövde okunamadı
  }
  if (!res.ok) throw new Error(typeof j.error === 'string' ? j.error : 'Tarama başarısız');
  return j;
}

async function requestChunkWithRetry(url: string): Promise<ChunkPayload> {
  try {
    return await requestChunk(url);
  } catch (err) {
    await new Promise((r) => setTimeout(r, 700));
    try {
      return await requestChunk(url);
    } catch {
      throw err;
    }
  }
}

export async function runChunkedScan<T>(o: ChunkedScanOptions<T>): Promise<ChunkedScanResult<T>> {
  const chunkSize = o.chunkSize ?? 20;
  const concurrency = o.concurrency ?? 4;

  const rowsKey = o.rowsKey ?? 'rows';
  const rowsOf = (j: ChunkPayload): T[] => {
    const v = j[rowsKey];
    return Array.isArray(v) ? (v as T[]) : [];
  };

  const buildUrl = (offset: number, limit: number) => {
    const qs = new URLSearchParams({
      [o.param]: o.value,
      offset: String(offset),
      limit: String(limit),
    });
    if (o.refresh) qs.set('refresh', '1');
    if (o.extraParams) {
      for (const [k, v] of Object.entries(o.extraParams)) qs.set(k, v);
    }
    return `${o.url}?${qs.toString()}`;
  };

  const first = await requestChunkWithRetry(buildUrl(0, chunkSize));
  const firstRows = rowsOf(first);
  const total = Math.max(0, Number(first.total ?? first.scanned ?? firstRows.length) || firstRows.length);

  let rows: T[] = [...firstRows];
  let scanned = first.scanned ?? firstRows.length;
  let analyzed = first.analyzed ?? firstRows.length;
  let updatedAt = first.updatedAt ?? null;
  let failed = 0;
  let done = scanned;

  const sorted = () => o.sort([...rows]);
  o.onProgress?.({ done, total, rows: sorted() });

  const offsets: number[] = [];
  for (let off = chunkSize; off < total; off += chunkSize) offsets.push(off);

  let idx = 0;
  const worker = async () => {
    while (idx < offsets.length) {
      const off = offsets[idx++];
      const limit = Math.min(chunkSize, total - off);
      try {
        const j = await requestChunkWithRetry(buildUrl(off, limit));
        const part = rowsOf(j);
        rows = rows.concat(part);
        scanned += j.scanned ?? limit;
        analyzed += j.analyzed ?? part.length;
        if (j.updatedAt && (!updatedAt || j.updatedAt > updatedAt)) updatedAt = j.updatedAt;
      } catch {
        failed += 1;
        scanned += limit;
      } finally {
        done = Math.min(total, done + limit);
        o.onProgress?.({ done, total, rows: sorted() });
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, offsets.length) }, worker));

  return { rows: sorted(), scanned, analyzed, total, failed, updatedAt };
}
