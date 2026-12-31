import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Radar,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  CircleDot,
  ChevronDown,
  Search,
  X,
} from 'lucide-react';
import type { EmaProScanResponse, EmaProScanRow, EmaScanStatus } from '../types';
import { getCurrencySymbol } from '../currency';
import { runChunkedScan } from '../scanChunks';

const STATUS_ORDER: Record<string, number> = { AL: 0, SAT: 1, STOP: 2, POZİSYON: 3, NAKİT: 4 };

function sortEmaRows(rows: EmaProScanRow[]) {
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

interface EmaProScanViewProps {
  activeSymbol: string;
  onSelect: (symbol: string) => void;
}

const MARKETS: { key: string; label: string }[] = [
  { key: 'all', label: 'Tüm Piyasalar' },
  { key: 'bist', label: 'BIST Tümü' },
  { key: 'bist30', label: 'BIST 30' },
  { key: 'bist100', label: 'BIST 100' },
  { key: 'bist500', label: 'BIST 500' },
  { key: 'stocks', label: 'ABD Hisseleri' },
  { key: 'etf', label: 'ETF' },
  { key: 'global', label: 'Global' },
  { key: 'crypto', label: 'Kripto' },
  { key: 'commodities', label: 'Emtia' },
  { key: 'custom', label: 'Listem' },
];

type FilterTab = 'SINYAL' | EmaScanStatus | 'TUMU';

const STATUS_META: Record<EmaScanStatus, { label: string; badge: string; tile: string }> = {
  AL: {
    label: 'AL',
    badge: 'bg-[#26a69a]/20 text-[#26a69a] border border-[#26a69a]/50',
    tile: 'border-[#26a69a]/40',
  },
  SAT: {
    label: 'SAT',
    badge: 'bg-[#ef5350]/20 text-[#ef5350] border border-[#ef5350]/50',
    tile: 'border-[#ef5350]/40',
  },
  STOP: {
    label: 'STOP',
    badge: 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/50',
    tile: 'border-fuchsia-500/40',
  },
  POZİSYON: {
    label: 'AÇIK POZİSYON',
    badge: 'bg-blue-500/20 text-blue-300 border border-blue-500/50',
    tile: 'border-blue-500/40',
  },
  NAKİT: {
    label: 'NAKİT',
    badge: 'bg-slate-600/25 text-slate-300 border border-[#2a2e39]',
    tile: 'border-[#2a2e39]',
  },
};

function fmtPrice(v: number | null, symbol: string) {
  if (v === null || !Number.isFinite(v)) return '-';
  const d = v < 10 ? 4 : 2;
  return `${getCurrencySymbol(symbol)}${v.toFixed(d)}`;
}

export default function EmaProScanView({ activeSymbol, onSelect }: EmaProScanViewProps) {
  const [market, setMarket] = useState('all');
  const [data, setData] = useState<EmaProScanResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [filter, setFilter] = useState<FilterTab>('SINYAL');
  const [query, setQuery] = useState('');

  const fetchScan = useCallback(async (m: string, force = false) => {
    setLoading(true);
    setError(null);
    setWarning(null);
    setProgress(null);
    try {
      const res = await runChunkedScan<EmaProScanRow>({
        url: '/api/tarama/ema-pro',
        param: 'market',
        value: m,
        refresh: force,
        sort: sortEmaRows,
        onProgress: ({ done, total }) => setProgress({ done, total }),
      });
      setData({
        market: m,
        interval: '1d',
        scanned: res.scanned,
        analyzed: res.analyzed,
        rows: res.rows,
        updatedAt: res.updatedAt || new Date().toISOString(),
      } as EmaProScanResponse);
      if (res.failed > 0) {
        setWarning(`${res.failed} parça taranamadı; eksik hisseler için Yenile'ye basın.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bağlantı hatası');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setData(null);
    fetchScan(market, false);
  }, [market, fetchScan]);

  const rows = data?.rows ?? [];

  const counts = useMemo(() => {
    const c: Record<EmaScanStatus, number> = { AL: 0, SAT: 0, STOP: 0, POZİSYON: 0, NAKİT: 0 };
    for (const r of rows) c[r.status] = (c[r.status] || 0) + 1;
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    return rows.filter((r) => {
      const statusOk =
        filter === 'TUMU'
          ? true
          : filter === 'SINYAL'
            ? r.status !== 'NAKİT'
            : r.status === filter;
      if (!statusOk) return false;
      if (!q) return true;
      return r.symbol.toUpperCase().includes(q) || (r.name || '').toUpperCase().includes(q);
    });
  }, [rows, filter, query]);

  const signalCount = counts.AL + counts.SAT + counts.STOP + counts.POZİSYON;
  const activeMarketLabel = MARKETS.find((m) => m.key === market)?.label ?? market;

  const tabs: { key: FilterTab; label: string; count: number; className: string }[] = [
    {
      key: 'SINYAL',
      label: 'SİNYALLER',
      count: signalCount,
      className: 'bg-[#2962ff]/20 text-[#60a5fa] border-[#2962ff]/50',
    },
    {
      key: 'AL',
      label: 'AL',
      count: counts.AL,
      className: 'bg-[#26a69a]/20 text-[#26a69a] border-[#26a69a]/50',
    },
    {
      key: 'SAT',
      label: 'SAT',
      count: counts.SAT,
      className: 'bg-[#ef5350]/20 text-[#ef5350] border-[#ef5350]/50',
    },
    {
      key: 'STOP',
      label: 'STOP',
      count: counts.STOP,
      className: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/50',
    },
    {
      key: 'POZİSYON',
      label: 'POZİSYON',
      count: counts.POZİSYON,
      className: 'bg-blue-500/20 text-blue-300 border-blue-500/50',
    },
    {
      key: 'TUMU',
      label: 'TÜMÜ',
      count: rows.length,
      className: 'bg-slate-500/20 text-slate-200 border-slate-400/50',
    },
  ];

  return (
    <section className="h-full flex flex-col bg-[#131722] border border-[#2a2e39] rounded-lg overflow-hidden">
      {/* Başlık ve kontroller */}
      <div className="shrink-0 px-3 py-2.5 border-b border-[#2a2e39] bg-[#0f131d]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-md bg-gradient-to-br from-[#2962ff] to-[#26a69a] flex items-center justify-center shrink-0">
              <Radar className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-bold text-white tracking-wide uppercase">
                EMA Pro v2 Taraması
              </h2>
              <p className="text-[10px] text-slate-400 truncate">
                BIST 100 EMA Pro v2 · Erken Satış Önleyici (PhillipCapital) · Günlük grafik
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <select
                aria-label="Tarama piyasası"
                value={market}
                onChange={(e) => setMarket(e.target.value)}
                className="appearance-none bg-[#131722] border border-[#2a2e39] rounded pl-2.5 pr-8 py-1.5 text-[11px] font-semibold text-[#60a5fa] focus:outline-none focus:border-[#2962ff] cursor-pointer"
              >
                {MARKETS.map((m) => (
                  <option key={m.key} value={m.key} className="bg-[#131722] text-white font-normal">
                    {m.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <button
              onClick={() => fetchScan(market, true)}
              disabled={loading}
              title="Taramayı yenile"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] text-[11px] font-medium text-white transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#2962ff]' : ''}`} />
              <span>Yenile</span>
            </button>
          </div>
        </div>

        {/* Bilgi satırı */}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400">
          <span>
            Piyasa: <span className="text-slate-200 font-semibold">{activeMarketLabel}</span>
          </span>
          <span>
            Taranan:{' '}
            <span className="text-slate-200 font-mono">
              {loading && progress
                ? `${progress.done} / ${progress.total}`
                : data?.scanned ?? '-'}
            </span>
          </span>
          <span>
            Analiz edilen: <span className="text-slate-200 font-mono">{data?.analyzed ?? '-'}</span>
          </span>
          {warning && <span className="text-amber-400">{warning}</span>}
          {data?.updatedAt && (
            <span>
              Son tarama:{' '}
              <span className="text-slate-200 font-mono">
                {new Date(data.updatedAt).toLocaleTimeString('tr-TR')}
              </span>
            </span>
          )}
          <span className="text-slate-500">
            Tüm semboller taranır; sonuçlar son mumdaki AL / SAT / STOP ve açık pozisyona göre listelenir.
          </span>
        </div>

        {/* Arama + filtre sekmeleri */}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[160px] max-w-xs">
            <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Sembol veya şirket ara..."
              className="w-full bg-[#131722] border border-[#2a2e39] rounded pl-7 pr-6 py-1.5 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2962ff]"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                title="Temizle"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setFilter(t.key)}
                className={`px-2 py-1 rounded text-[10px] font-semibold border transition cursor-pointer ${
                  filter === t.key
                    ? t.className
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
                <span className="ml-1 font-mono opacity-80">{t.count}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sonuç listesi */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#2a2e39]/60">
        {loading && !data ? (
          <div className="p-4 space-y-2.5">
            <div className="text-[11px] text-[#60a5fa]/90 flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              {activeMarketLabel} taranıyor, tüm sembollerin günlük mumları çekiliyor...
              {progress ? ` (${progress.done} / ${progress.total})` : ''}
            </div>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-16 rounded bg-[#1e222d] animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-6 text-center text-xs text-[#ef5350]">
            {error}
            <div className="mt-2">
              <button
                onClick={() => fetchScan(market, true)}
                className="px-3 py-1.5 rounded bg-[#2962ff] text-white text-xs font-semibold cursor-pointer"
              >
                Tekrar Dene
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {rows.length === 0
              ? 'Tarama sonucu boş. Yenile butonuna basarak tekrar deneyin.'
              : 'Bu filtrede sonuç bulunamadı.'}
          </div>
        ) : (
          filtered.map((r) => (
            <TaramaRow
              key={r.symbol}
              row={r}
              active={r.symbol === activeSymbol}
              onClick={() => onSelect(r.symbol)}
            />
          ))
        )}
      </div>
    </section>
  );
}

function TaramaRow({
  row: r,
  active,
  onClick,
}: {
  row: EmaProScanRow;
  active: boolean;
  onClick: () => void;
}) {
  const meta = STATUS_META[r.status];
  const cur = getCurrencySymbol(r.symbol);
  const up = r.changePct >= 0;

  return (
    <button
      onClick={onClick}
      className={`w-full text-left px-3 py-2.5 sm:px-4 transition cursor-pointer ${
        active
          ? 'bg-[#2962ff]/15 border-l-2 border-l-[#2962ff]'
          : 'hover:bg-[#1b2030] border-l-2 border-l-transparent'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span className="font-semibold text-sm text-white">{r.symbol}</span>
          <span
            className={`text-[8px] font-bold px-1.5 py-0.5 rounded ${
              r.market === 'BIST'
                ? 'bg-red-500/20 text-red-300'
                : r.market === 'KRİPTO'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-[#2962ff]/20 text-[#60a5fa]'
            }`}
          >
            {r.market}
          </span>
          <span
            className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded ${meta.badge}`}
          >
            {r.status === 'AL' && <TrendingUp className="w-2.5 h-2.5" />}
            {r.status === 'SAT' && <TrendingDown className="w-2.5 h-2.5" />}
            {r.status === 'STOP' && <ShieldAlert className="w-2.5 h-2.5" />}
            {r.status === 'POZİSYON' && <CircleDot className="w-2.5 h-2.5" />}
            {meta.label}
          </span>
          {r.lastSignal && (
            <span className="text-[10px] text-slate-400">
              Son sinyal:{' '}
              <span className="font-semibold text-slate-200">{r.lastSignal.type}</span> ·{' '}
              {r.lastSignal.barsAgo === 0 ? 'bu mum' : `${r.lastSignal.barsAgo} mum önce`}
              {' · '}
              {new Date(r.lastSignal.time * 1000).toLocaleDateString('tr-TR')}
            </span>
          )}
        </div>
        <div className="text-right shrink-0 font-mono tabular-nums">
          <div className="text-sm font-medium text-slate-100">
            {cur}
            {r.price.toFixed(r.price < 10 ? 4 : 2)}
          </div>
          <div className={`text-[11px] font-medium ${up ? 'text-[#26a69a]' : 'text-[#ef5350]'}`}>
            {up ? '+' : ''}
            {r.changePct.toFixed(2)}%
          </div>
        </div>
      </div>

      <div className="text-[10px] text-slate-400 truncate mt-0.5">
        {r.name}
        {r.sector ? ` · ${r.sector}` : ''}
      </div>

      <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 text-[9.5px] font-mono tabular-nums">
        <div className={`bg-[#0f131d] rounded px-1.5 py-1 border ${meta.tile}`}>
          <div className="text-[8px] font-sans text-slate-500">Trend (EMA 50)</div>
          <div className={r.trendUp ? 'text-[#26a69a] font-semibold' : 'text-[#ef5350] font-semibold'}>
            {r.trendUp ? 'YUKARI' : 'AŞAĞI'}
          </div>
        </div>
        <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
          <div className="text-[8px] font-sans text-slate-500">EMA 9 / 21</div>
          <div className={r.emaBull ? 'text-[#26a69a] font-semibold' : 'text-[#ef5350] font-semibold'}>
            {r.emaBull ? 'BOĞA' : 'AYI'}
          </div>
          <div className="text-[8px] text-slate-500">
            {r.ema9 !== null ? r.ema9.toFixed(2) : '-'} / {r.ema21 !== null ? r.ema21.toFixed(2) : '-'}
          </div>
        </div>
        <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
          <div className="text-[8px] font-sans text-slate-500">Hacim (RVol)</div>
          <div className={r.volOk ? 'text-[#26a69a] font-semibold' : 'text-orange-300 font-semibold'}>
            {r.volRatio.toFixed(2)}x {r.volOk ? 'ONAY' : 'ZAYIF'}
          </div>
        </div>
        <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
          <div className="text-[8px] font-sans text-slate-500">VWMA 20</div>
          <div className={r.vwmaOk ? 'text-[#26a69a] font-semibold' : 'text-orange-300 font-semibold'}>
            {r.vwmaOk ? 'ONAY' : 'ZAYIF'}
          </div>
        </div>
        <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
          <div className="text-[8px] font-sans text-slate-500">Pozisyon</div>
          {r.inPos ? (
            <>
              <div className="text-blue-300 font-semibold">AÇIK ({r.barsHeld ?? 0} mum)</div>
              <div className="text-[8px] text-slate-500">Giriş {fmtPrice(r.entryPrice, r.symbol)}</div>
            </>
          ) : (
            <div className="text-slate-300 font-semibold">NAKİTTE</div>
          )}
        </div>
        <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
          <div className="text-[8px] font-sans text-slate-500">Aktif Stop</div>
          {r.inPos && r.stopPrice !== null ? (
            <>
              <div className="text-fuchsia-300 font-semibold">{fmtPrice(r.stopPrice, r.symbol)}</div>
              {r.stopPct !== null && (
                <div className="text-[8px] text-slate-500">Uzaklık %{r.stopPct.toFixed(2)}</div>
              )}
            </>
          ) : (
            <div className="text-slate-500">-</div>
          )}
        </div>
      </div>
    </button>
  );
}
