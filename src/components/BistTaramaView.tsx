import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Flame,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  ChevronDown,
  Search,
  X,
} from 'lucide-react';
import type { BistTaramaResponse, BistTaramaRow } from '../types';
import { getCurrencySymbol } from '../currency';
import { runChunkedScan } from '../scanChunks';

function sortBistRows(rows: BistTaramaRow[]) {
  return [...rows].sort((a, b) => {
    if (!!b.spike !== !!a.spike) return b.spike ? 1 : -1;
    if (b.volRatio !== a.volRatio) return b.volRatio - a.volRatio;
    return (b.tlVol || 0) - (a.tlVol || 0);
  });
}

interface BistTaramaViewProps {
  kind: 'hacim' | 'dip';
  activeSymbol: string;
  onSelect: (symbol: string) => void;
}

// EMA Pro taramasındaki piyasa listesinin aynısı.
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

// dip_tarama.txt içindeki 16 grup (40 hisse, son grup 29). Hacim Patlaması tüm BIST'i tarar.
const GROUP_SIZES = [40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 29];
const DIP_GROUP_OPTIONS: { key: string; label: string }[] = [
  { key: 'all', label: `Tüm Gruplar (${GROUP_SIZES.reduce((a, b) => a + b, 0)} hisse)` },
  ...GROUP_SIZES.map((n, i) => ({ key: String(i + 1), label: `Grup ${i + 1} (${n} hisse)` })),
];

const SCAN_META = {
  hacim: {
    title: 'Hacim Patlaması',
    desc: 'Hacim / 20 günlük ortalama ≥ 2.5x · Alım Patlaması (yeşil mum) / Satış Patlaması (kırmızı mum) · Tüm BIST',
    icon: Flame,
    accentText: 'text-orange-300',
    accentBg: 'from-orange-500 to-amber-400',
    tile: 'border-orange-500/40',
  },
  dip: {
    title: 'Dip Taraması',
    desc: 'SuperTrend dipten dönüş (son 5 bar) + hacim ve VWMA onayı (dip_tarama.txt)',
    icon: TrendingUp,
    accentText: 'text-emerald-300',
    accentBg: 'from-emerald-500 to-[#26a69a]',
    tile: 'border-emerald-500/40',
  },
} as const;

function fmtVol(v?: number) {
  if (v === undefined || !Number.isFinite(v)) return '-';
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)} Mr ₺`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)} Mn ₺`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)} B ₺`;
  return `${Math.round(v)} ₺`;
}

export default function BistTaramaView({ kind, activeSymbol, onSelect }: BistTaramaViewProps) {
  const meta = SCAN_META[kind];
  const Icon = meta.icon;
  const [group, setGroup] = useState('all');
  const [market, setMarket] = useState('all');
  const [data, setData] = useState<BistTaramaResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [query, setQuery] = useState('');
  const [sigFilter, setSigFilter] = useState<'PATLAMA' | 'ALIM' | 'SATIS' | 'TUMU'>('PATLAMA');

  const fetchScan = useCallback(
    async (g: string, m: string, force = false) => {
      setLoading(true);
      setError(null);
      setWarning(null);
      setProgress(null);
      try {
        const isDip = kind === 'dip';
        const res = await runChunkedScan<BistTaramaRow>({
          url: isDip ? '/api/tarama/dip' : '/api/tarama/hacim',
          param: 'group',
          value: m === 'bist' ? g : 'all',
          extraParams: { market: m },
          refresh: force,
          sort: sortBistRows,
          onProgress: ({ done, total }) => setProgress({ done, total }),
        });
        setData({
          scan: kind,
          group: g,
          interval: '1d',
          scanned: res.scanned,
          found: res.rows.length,
          rows: res.rows,
          updatedAt: res.updatedAt || new Date().toISOString(),
        } as BistTaramaResponse);
        if (res.failed > 0) {
          setWarning(`${res.failed} parça taranamadı; eksik hisseler için Yenile'ye basın.`);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Bağlantı hatası');
      } finally {
        setLoading(false);
      }
    },
    [kind]
  );

  useEffect(() => {
    setData(null);
    fetchScan(group, market, false);
  }, [group, market, fetchScan]);

  const rows = data?.rows ?? [];
  const counts = useMemo(() => {
    let alim = 0;
    let satis = 0;
    let tumu = 0;
    for (const r of rows) {
      if (kind === 'hacim' && r.symbol === 'DUNYH.IS') continue;
      tumu += 1;
      if (r.spike && r.bullish) alim += 1;
      else if (r.spike && !r.bullish) satis += 1;
    }
    return { alim, satis, patlama: alim + satis, tumu };
  }, [rows, kind]);
  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    return rows.filter((r) => {
      // DUNYH verisi hatalı göründüğü için Hacim Patlaması listesinde gösterilmez.
      if (kind === 'hacim' && r.symbol === 'DUNYH.IS') return false;
      if (kind !== 'dip') {
        if (sigFilter === 'PATLAMA' && !r.spike) return false;
        if (sigFilter === 'ALIM' && !(r.spike && r.bullish)) return false;
        if (sigFilter === 'SATIS' && !(r.spike && !r.bullish)) return false;
      }
      if (!q) return true;
      return r.symbol.toUpperCase().includes(q) || (r.name || '').toUpperCase().includes(q);
    });
  }, [rows, query, kind, sigFilter]);
  const tabs: {
    key: 'PATLAMA' | 'ALIM' | 'SATIS' | 'TUMU';
    label: string;
    count: number;
    className: string;
  }[] = [
    {
      key: 'PATLAMA',
      label: 'TÜM PATLAMALAR',
      count: counts.patlama,
      className: 'bg-orange-500/20 text-orange-300 border-orange-500/50',
    },
    {
      key: 'ALIM',
      label: 'ALIM PATLAMASI',
      count: counts.alim,
      className: 'bg-[#26a69a]/20 text-[#26a69a] border-[#26a69a]/50',
    },
    {
      key: 'SATIS',
      label: 'SATIŞ PATLAMASI',
      count: counts.satis,
      className: 'bg-[#ef5350]/20 text-[#ef5350] border-[#ef5350]/50',
    },
    {
      key: 'TUMU',
      label: 'TÜMÜ',
      count: counts.tumu,
      className: 'bg-slate-500/20 text-slate-200 border-slate-400/50',
    },
  ];
  const shownCount = kind === 'dip' ? rows.length : filtered.length;

  const activeMarketLabel = MARKETS.find((m) => m.key === market)?.label ?? market;
  const activeGroupLabel =
    kind === 'dip' && market === 'bist'
      ? DIP_GROUP_OPTIONS.find((g) => g.key === group)?.label ?? group
      : activeMarketLabel;

  return (
    <section className="h-full flex flex-col bg-[#131722] border border-[#2a2e39] rounded-lg overflow-hidden">
      {/* Başlık ve kontroller */}
      <div className="shrink-0 px-3 py-2.5 border-b border-[#2a2e39] bg-[#0f131d]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-7 h-7 rounded-md bg-gradient-to-br ${meta.accentBg} flex items-center justify-center shrink-0`}
            >
              <Icon className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-bold text-white tracking-wide uppercase">{meta.title}</h2>
              <p className="text-[10px] text-slate-400 truncate">{meta.desc}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <select
                aria-label="Tarama piyasası"
                value={market}
                onChange={(e) => setMarket(e.target.value)}
                className={`appearance-none bg-[#131722] border border-[#2a2e39] rounded pl-2.5 pr-8 py-1.5 text-[11px] font-semibold ${meta.accentText} focus:outline-none focus:border-[#2962ff] cursor-pointer`}
              >
                {MARKETS.map((m) => (
                  <option key={m.key} value={m.key} className="bg-[#131722] text-white font-normal">
                    {m.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            {kind === 'dip' && market === 'bist' && (
              <div className="relative">
                <select
                  aria-label="Tarama grubu"
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  className={`appearance-none bg-[#131722] border border-[#2a2e39] rounded pl-2.5 pr-8 py-1.5 text-[11px] font-semibold ${meta.accentText} focus:outline-none focus:border-[#2962ff] cursor-pointer`}
                >
                  {DIP_GROUP_OPTIONS.map((g) => (
                    <option key={g.key} value={g.key} className="bg-[#131722] text-white font-normal">
                      {g.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            )}
            <button
              onClick={() => fetchScan(group, market, true)}
              disabled={loading}
              title="Taramayı yenile"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] text-[11px] font-medium text-white transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#2962ff]' : ''}`} />
              <span>Yenile</span>
            </button>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400">
          <span>
            Piyasa: <span className="text-slate-200 font-semibold">{activeMarketLabel}</span>
          </span>
          {kind === 'dip' && market === 'bist' && (
            <span>
              Grup: <span className="text-slate-200 font-semibold">{activeGroupLabel}</span>
            </span>
          )}
          <span>
            Taranan:{' '}
            <span className="text-slate-200 font-mono">
              {loading && progress
                ? `${progress.done} / ${progress.total}`
                : data?.scanned ?? '-'}
            </span>
          </span>
          {warning && <span className="text-amber-400">{warning}</span>}
          <span>
            Bulunan: <span className="text-slate-200 font-mono">{data ? shownCount : '-'}</span>
          </span>
          {data?.updatedAt && (
            <span>
              Son tarama:{' '}
              <span className="text-slate-200 font-mono">
                {new Date(data.updatedAt).toLocaleTimeString('tr-TR')}
              </span>
            </span>
          )}
          <span className="text-slate-500">
            Koşulu sağlayan hisseler hacim oranı büyükten küçüğe sıralanır.
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          {kind !== 'dip' && (
            <div className="flex flex-col items-stretch gap-1 w-44 shrink-0">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setSigFilter(t.key)}
                  className={`px-2.5 py-1.5 rounded text-[10px] font-semibold border transition cursor-pointer text-left ${
                    sigFilter === t.key
                      ? t.className
                      : 'border-[#2a2e39] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                  <span className="ml-1 font-mono opacity-80">{t.count}</span>
                </button>
              ))}
            </div>
          )}
          <div className="mt-2 relative max-w-xs">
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
        </div>
      </div>

      {/* Sonuç listesi */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#2a2e39]/60">
        {loading && !data ? (
          <div className="p-4 space-y-2.5">
            <div className="text-[11px] text-slate-300/90 flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              {activeGroupLabel} taranıyor...{progress ? ` (${progress.done} / ${progress.total})` : ''}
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
                onClick={() => fetchScan(group, market, true)}
                className="px-3 py-1.5 rounded bg-[#2962ff] text-white text-xs font-semibold cursor-pointer"
              >
                Tekrar Dene
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {rows.length === 0
              ? 'Koşulu sağlayan hisse bulunamadı.'
              : 'Bu aramada sonuç bulunamadı.'}
          </div>
        ) : (
          filtered.map((r) => (
            <BistTaramaRowView
              key={r.symbol}
              row={r}
              kind={kind}
              active={r.symbol === activeSymbol}
              onClick={() => onSelect(r.symbol)}
            />
          ))
        )}
      </div>
    </section>
  );
}

function BistTaramaRowView({
  row: r,
  kind,
  active,
  onClick,
}: {
  row: BistTaramaRow;
  kind: 'hacim' | 'dip';
  active: boolean;
  onClick: () => void;
}) {
  const cur = getCurrencySymbol(r.symbol);
  const up = r.changePct >= 0;
  const rsi = r.rsi;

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
          <span className="font-semibold text-sm text-white">{r.symbol.replace('.IS', '')}</span>
          <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-red-500/20 text-red-300">
            BIST
          </span>
          {kind !== 'dip' && (
            <span
              className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                !r.spike
                  ? 'bg-slate-600/25 text-slate-300 border-[#2a2e39]'
                  : r.bullish
                    ? 'bg-[#26a69a]/20 text-[#26a69a] border-[#26a69a]/50'
                    : 'bg-[#ef5350]/20 text-[#ef5350] border-[#ef5350]/50'
              }`}
            >
              {r.spike ? (r.bullish ? 'ALIM PATLAMA' : 'SATIŞ PATLAMA') : 'Normal'}
            </span>
          )}
          <span className="text-[10px] text-slate-400 truncate">{r.name}</span>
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

      <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 text-[9.5px] font-mono tabular-nums">
        <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-orange-500/40">
          <div className="text-[8px] font-sans text-slate-500">Hacim Oranı</div>
          <div className="text-amber-300 font-semibold">{r.volRatio.toFixed(2)}x</div>
        </div>
        <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
          <div className="text-[8px] font-sans text-slate-500">Hacim (TL)</div>
          <div className="text-[#26a69a] font-semibold">{fmtVol(r.tlVol)}</div>
        </div>
        <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
          <div className="text-[8px] font-sans text-slate-500">RSI (14)</div>
          <div className="text-orange-300 font-semibold">
            {rsi !== null && rsi !== undefined ? rsi.toFixed(1) : '-'}
          </div>
        </div>
        {kind !== 'dip' ? (
          <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
            <div className="text-[8px] font-sans text-slate-500">20g Ort. Hacim</div>
            <div className="text-slate-200 font-semibold">{fmtVol(r.tlAvg)}</div>
          </div>
        ) : (
          <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
            <div className="text-[8px] font-sans text-slate-500">SuperTrend</div>
            <div className="text-[#26a69a] font-semibold">YÜKSELİŞ</div>
          </div>
        )}
        {kind === 'dip' ? (
          <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
            <div className="text-[8px] font-sans text-slate-500">Dipten Dönüş</div>
            <div className="text-emerald-300 font-semibold">
              {r.dipBarsAgo === 0 ? 'Bu mum' : `${r.dipBarsAgo ?? 0} bar önce`}
            </div>
            <div className="text-[8px] text-slate-500">
              VWMA {r.vwma !== null && r.vwma !== undefined ? `₺${r.vwma.toFixed(2)}` : '-'}
            </div>
          </div>
        ) : (
          <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
            <div className="text-[8px] font-sans text-slate-500">20g Ort. Hacim</div>
            <div className="text-slate-200 font-semibold">{fmtVol(r.tlAvg)}</div>
          </div>
        )}
      </div>
    </button>
  );
}
