import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  Search,
  Plus,
  Check,
  X,
  Flame,
  Radar,
  Gauge,
  ChevronDown,
} from 'lucide-react';
import type {
  SymbolSearchResult,
  VolumeSurgeItem,
  WatchlistGroup,
  WatchlistItem,
} from '../types';
import { getCurrencySymbol } from '../currency';
import { runChunkedScan } from '../scanChunks';

function sortSurgeRows(rows: VolumeSurgeItem[]) {
  return [...rows].sort((a, b) => {
    if (b.volRatio !== a.volRatio) return b.volRatio - a.volRatio;
    return b.force - a.force;
  });
}

interface WatchlistPanelProps {
  items: WatchlistItem[];
  activeSymbol: string;
  loading: boolean;
  group: WatchlistGroup;
  onGroupChange: (group: WatchlistGroup) => void;
  onSelect: (symbol: string) => void;
  onRefresh: () => void;
}

const GROUPS: { key: WatchlistGroup; label: string }[] = [
  { key: 'stocks', label: 'ABD Hisseleri' },
  { key: 'etf', label: 'ETF' },
  { key: 'bist30', label: 'BIST 30' },
  { key: 'bist100', label: 'BIST 100' },
  { key: 'bist500', label: 'BIST 500' },
  { key: 'global', label: 'Global' },
  { key: 'commodities', label: 'Emtia' },
  { key: 'crypto', label: 'Kripto' },
  { key: 'indices_us', label: 'ABD Endeks' },
  { key: 'indices_eu', label: 'Avrupa Endeks' },
  { key: 'indices_asia', label: 'Asya Endeks' },
  { key: 'indices_misc', label: 'Diğer Endeksler' },
  { key: 'rates', label: 'Faiz' },
  { key: 'forex', label: 'Döviz' },
  { key: 'custom', label: 'Listem' },
];

type FilterTab = 'ALL' | 'LONG' | 'SHORT' | 'HACIM';

export default function WatchlistPanel({
  items,
  activeSymbol,
  loading,
  group,
  onGroupChange,
  onSelect,
  onRefresh,
}: WatchlistPanelProps) {
  const [filter, setFilter] = useState<FilterTab>('ALL');

  // Tüm ABD hisse + ETF dizini araması
  const [query, setQuery] = useState('');
  const [catalogResults, setCatalogResults] = useState<SymbolSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [addedSymbols, setAddedSymbols] = useState<Set<string>>(new Set());
  const searchTimer = useRef<number | null>(null);

  // Hacim artışı tarayıcısı — seçili üst kategoriyi tarar
  const [surgeItems, setSurgeItems] = useState<VolumeSurgeItem[]>([]);
  const [surgeLoading, setSurgeLoading] = useState(false);
  const [surgeError, setSurgeError] = useState<string | null>(null);
  const [surgeUpdatedAt, setSurgeUpdatedAt] = useState<string | null>(null);
  const [surgeProgress, setSurgeProgress] = useState<{ done: number; total: number } | null>(null);
  const [surgeWarning, setSurgeWarning] = useState<string | null>(null);

  const trimmedQuery = query.trim();

  // Dizin araması (debounce)
  useEffect(() => {
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    if (!trimmedQuery) {
      setCatalogResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    searchTimer.current = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/symbols/search?q=${encodeURIComponent(trimmedQuery)}`);
        const data = await res.json();
        if (res.ok && Array.isArray(data.results)) {
          setCatalogResults(data.results);
        }
      } catch {
        // ignore
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => {
      if (searchTimer.current) window.clearTimeout(searchTimer.current);
    };
  }, [trimmedQuery]);

  const fetchSurge = useCallback(async (market: WatchlistGroup, force = false) => {
    setSurgeLoading(true);
    setSurgeError(null);
    setSurgeWarning(null);
    setSurgeProgress(null);
    try {
      const res = await runChunkedScan<VolumeSurgeItem>({
        url: '/api/volume-surge',
        param: 'market',
        value: market,
        rowsKey: 'surges',
        refresh: force,
        sort: sortSurgeRows,
        onProgress: ({ done, total }) => setSurgeProgress({ done, total }),
      });
      setSurgeItems(res.rows);
      setSurgeUpdatedAt(res.updatedAt);
      if (res.failed > 0) {
        setSurgeWarning(`${res.failed} parça taranamadı; Yenile'ye basın.`);
      }
    } catch (err) {
      setSurgeError(err instanceof Error ? err.message : 'Bağlantı hatası');
    } finally {
      setSurgeLoading(false);
    }
  }, []);

  useEffect(() => {
    if (filter === 'HACIM') {
      setSurgeItems([]);
      fetchSurge(group);
    }
  }, [filter, group, fetchSurge]);

  const addToCustom = async (symbol: string, name?: string) => {
    try {
      const res = await fetch('/api/watchlist/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol, name }),
      });
      if (res.ok) {
        setAddedSymbols((prev) => new Set(prev).add(symbol));
        onRefresh();
      }
    } catch {
      // ignore
    }
  };

  const removeFromCustom = async (symbol: string) => {
    try {
      const res = await fetch(`/api/watchlist/custom/${encodeURIComponent(symbol)}`, {
        method: 'DELETE',
      });
      if (res.ok) onRefresh();
    } catch {
      // ignore
    }
  };

  // En iyi sinyaller üstte olacak şekilde sırala
  const filteredItems = useMemo(() => {
    const list = items.filter((item) => {
      if (item.catalog) return filter === 'ALL';
      if (filter === 'ALL' || filter === 'HACIM') return true;
      return item.direction === filter;
    });
    return [...list].sort((a, b) => {
      if (filter === 'LONG') return b.score - a.score || b.confidence - a.confidence;
      if (filter === 'SHORT') return a.score - b.score || b.confidence - a.confidence;
      // TÜMÜ: güçlü sinyaller üste (mutlak skor)
      return Math.abs(b.score) - Math.abs(a.score) || b.confidence - a.confidence;
    });
  }, [items, filter]);

  // AI Fırsat Radarı: en uygun LONG ve SHORT adayları
  const opportunities = useMemo(() => {
    const longs = [...items]
      .filter((i) => i.direction === 'LONG')
      .sort((a, b) => b.confidence - a.confidence || b.score - a.score)
      .slice(0, 3);
    const shorts = [...items]
      .filter((i) => i.direction === 'SHORT')
      .sort((a, b) => b.confidence - a.confidence || a.score - b.score)
      .slice(0, 3);
    return { longs, shorts };
  }, [items]);

  const longCount = items.filter((i) => i.direction === 'LONG').length;
  const shortCount = items.filter((i) => i.direction === 'SHORT').length;
  const activeGroupLabel = GROUPS.find((g) => g.key === group)?.label ?? '';

  return (
    <aside className="flex flex-col h-full bg-[#131722] border border-[#2a2e39] rounded-lg overflow-hidden">
      {/* Başlık */}
      <div className="px-3 py-2.5 border-b border-[#2a2e39] flex items-center justify-between">
        <div>
          <h2 className="text-xs font-semibold text-white tracking-wide uppercase">
            Piyasa &amp; AI Tarayıcı
          </h2>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {activeGroupLabel}: {longCount} Long · {shortCount} Short
          </p>
        </div>
        <button
          onClick={onRefresh}
          title="Listeyi Yenile"
          className="p-1.5 rounded hover:bg-[#1e222d] text-slate-400 hover:text-white transition cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#2962ff]' : ''}`} />
        </button>
      </div>

      {/* Tüm piyasa arama kutusu (tüm ABD hisse + ETF + BIST) */}
      <div className="p-2 border-b border-[#2a2e39] bg-[#0f131d]">
        <div className="relative">
          <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tüm piyasa ara (ör. AAPL, THYAO, altın ETF...)"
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

      {/* Kategori combo box (açılır kutu) */}
      <div className="p-2 border-b border-[#2a2e39] bg-[#0f131d]">
        <div className="relative">
          <select
            aria-label="Piyasa kategorisi"
            value={group}
            onChange={(e) => {
              setQuery('');
              if (filter === 'HACIM') setFilter('ALL');
              onGroupChange(e.target.value as WatchlistGroup);
            }}
            className="w-full appearance-none bg-[#131722] border border-[#2a2e39] rounded pl-2.5 pr-8 py-1.5 text-[11px] font-semibold text-[#60a5fa] focus:outline-none focus:border-[#2962ff] cursor-pointer"
          >
            {GROUPS.map((g) => (
              <option key={g.key} value={g.key} className="bg-[#131722] text-white font-normal">
                {g.label}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {trimmedQuery ? (
        /* Dizin arama sonuçları */
        <div className="flex-1 overflow-y-auto divide-y divide-[#2a2e39]/50">
          {searching && !catalogResults.length ? (
            <div className="p-4 space-y-2.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-10 rounded bg-[#1e222d] animate-pulse" />
              ))}
            </div>
          ) : catalogResults.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              "{trimmedQuery}" için sonuç yok. ABD hisse/ETF sembolü veya şirket adı deneyin.
            </div>
          ) : (
            catalogResults.map((r) => (
              <div
                key={r.symbol}
                onClick={() => onSelect(r.symbol)}
                className={`px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition ${
                  r.symbol === activeSymbol ? 'bg-[#2962ff]/15' : 'hover:bg-[#1b2030]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-xs text-white">{r.symbol}</span>
                    <span
                      className={`text-[8px] font-bold px-1 py-0.5 rounded ${
                        r.type === 'ETF'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-[#2962ff]/20 text-[#60a5fa]'
                      }`}
                    >
                      {r.type === 'ETF' ? 'ETF' : 'HİSSE'}
                    </span>
                    <span className="text-[9px] text-slate-500">{r.exchange}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate mt-0.5">{r.name}</div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    addToCustom(r.symbol, r.name);
                  }}
                  title="Listeme ekle"
                  className={`shrink-0 p-1.5 rounded border transition cursor-pointer ${
                    addedSymbols.has(r.symbol)
                      ? 'border-[#26a69a]/50 bg-[#26a69a]/15 text-[#26a69a]'
                      : 'border-[#2a2e39] hover:bg-[#2a2e39] text-slate-300'
                  }`}
                >
                  {addedSymbols.has(r.symbol) ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Plus className="w-3 h-3" />
                  )}
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          {/* AI Fırsat Radarı (LONG + SHORT) */}
          {filter !== 'HACIM' && (opportunities.longs.length > 0 || opportunities.shorts.length > 0) && (
            <div className="p-2 border-b border-[#2a2e39] bg-[#0f131d]">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-white mb-1.5">
                <Radar className="w-3 h-3 text-[#60a5fa]" />
                AI Fırsat Radarı — en uygun pozisyonlar
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <div className="text-[9px] text-[#26a69a] font-semibold mb-1">LONG ADAYLARI</div>
                  {opportunities.longs.length === 0 && (
                    <div className="text-[9px] text-slate-500">Yok</div>
                  )}
                  {opportunities.longs.map((it) => (
                    <button
                      key={it.symbol}
                      onClick={() => onSelect(it.symbol)}
                      className="w-full flex items-center justify-between px-1.5 py-1 mb-1 rounded bg-[#26a69a]/10 border border-[#26a69a]/30 hover:bg-[#26a69a]/20 cursor-pointer"
                    >
                      <span className="text-[10px] font-semibold text-[#26a69a]">
                        {it.symbol.replace('.IS', '')}
                      </span>
                      <span className="text-[9px] font-mono text-slate-300">
                        %{it.confidence} {it.score > 0 ? '+' : ''}
                        {Math.round(it.score)}
                      </span>
                    </button>
                  ))}
                </div>
                <div>
                  <div className="text-[9px] text-[#ef5350] font-semibold mb-1">SHORT ADAYLARI</div>
                  {opportunities.shorts.length === 0 && (
                    <div className="text-[9px] text-slate-500">Yok</div>
                  )}
                  {opportunities.shorts.map((it) => (
                    <button
                      key={it.symbol}
                      onClick={() => onSelect(it.symbol)}
                      className="w-full flex items-center justify-between px-1.5 py-1 mb-1 rounded bg-[#ef5350]/10 border border-[#ef5350]/30 hover:bg-[#ef5350]/20 cursor-pointer"
                    >
                      <span className="text-[10px] font-semibold text-[#ef5350]">
                        {it.symbol.replace('.IS', '')}
                      </span>
                      <span className="text-[9px] font-mono text-slate-300">
                        %{it.confidence} {Math.round(it.score)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Yön / Hacim filtre sekmeleri */}
          <div className="grid grid-cols-4 gap-1 p-2 border-b border-[#2a2e39] bg-[#0f131d]">
            {(['ALL', 'LONG', 'SHORT', 'HACIM'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`text-[10px] font-semibold py-1 rounded transition cursor-pointer flex items-center justify-center gap-1 ${
                  filter === tab
                    ? tab === 'LONG'
                      ? 'bg-[#26a69a]/20 text-[#26a69a] border border-[#26a69a]/50'
                      : tab === 'SHORT'
                        ? 'bg-[#ef5350]/20 text-[#ef5350] border border-[#ef5350]/50'
                        : tab === 'HACIM'
                          ? 'bg-orange-500/20 text-orange-300 border border-orange-500/50'
                          : 'bg-[#2962ff]/20 text-[#60a5fa] border border-[#2962ff]/50'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {tab === 'HACIM' && <Flame className="w-3 h-3" />}
                {tab === 'ALL' ? 'TÜMÜ' : tab}
              </button>
            ))}
          </div>

          {/* HACİM sekmesi: hacim artışı taraması */}
          {filter === 'HACIM' ? (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="px-2 py-1.5 border-b border-[#2a2e39]/70 bg-[#0f131d] flex items-center justify-between gap-1">
                <div className="flex items-center gap-1 text-[9px] text-slate-400">
                  <Flame className="w-3 h-3 text-orange-400" />
                  <span className="font-semibold text-orange-300">{activeGroupLabel}</span>
                  <span>taranıyor</span>
                  {surgeLoading && surgeProgress && (
                    <span className="font-mono">
                      {surgeProgress.done} / {surgeProgress.total}
                    </span>
                  )}
                  {surgeWarning && <span className="text-amber-400">{surgeWarning}</span>}
                </div>
                <button
                  onClick={() => fetchSurge(group, true)}
                  title="Hacim taramasını yenile"
                  className="p-1 rounded hover:bg-[#1e222d] text-slate-400 hover:text-white cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${surgeLoading ? 'animate-spin text-orange-400' : ''}`}
                  />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-[#2a2e39]/50">
                {surgeLoading && !surgeItems.length ? (
                  <div className="p-4 space-y-2.5">
                    <div className="text-[10px] text-orange-300/90">
                      {activeGroupLabel} hacim artışı için taranıyor...
                      {surgeProgress ? ` (${surgeProgress.done} / ${surgeProgress.total})` : ''}
                    </div>
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="h-14 rounded bg-[#1e222d] animate-pulse" />
                    ))}
                  </div>
                ) : surgeError ? (
                  <div className="p-4 text-center text-[11px] text-[#ef5350]">{surgeError}</div>
                ) : surgeItems.length === 0 ? (
                  <div className="p-5 text-center text-[11px] text-slate-500">
                    Hacim ortalamasının en az 1.2 katı hacme sahip hisse bulunamadı.
                    {surgeUpdatedAt && (
                      <div className="text-[9px] mt-1">
                        Son tarama: {new Date(surgeUpdatedAt).toLocaleTimeString('tr-TR')}
                      </div>
                    )}
                  </div>
                ) : (
                  surgeItems.map((it) => {
                    const up = it.direction === 'LONG';
                    const cur = it.market === 'BIST' ? '₺' : '$';
                    return (
                      <button
                        key={it.symbol}
                        onClick={() => onSelect(it.symbol)}
                        className={`w-full text-left px-3 py-2.5 transition cursor-pointer ${
                          it.symbol === activeSymbol
                            ? 'bg-[#2962ff]/15 border-l-2 border-l-[#2962ff]'
                            : 'hover:bg-[#1b2030] border-l-2 border-l-transparent'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-xs text-white">{it.symbol}</span>
                            <span
                              className={`text-[8px] font-bold px-1 py-0.5 rounded ${
                                it.market === 'BIST'
                                  ? 'bg-red-500/20 text-red-300'
                                  : 'bg-[#2962ff]/20 text-[#60a5fa]'
                              }`}
                            >
                              {it.market}
                            </span>
                            <span
                              className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-1 py-0.5 rounded ${
                                up
                                  ? 'bg-[#26a69a]/20 text-[#26a69a]'
                                  : 'bg-[#ef5350]/20 text-[#ef5350]'
                              }`}
                            >
                              {up ? (
                                <TrendingUp className="w-2.5 h-2.5" />
                              ) : (
                                <TrendingDown className="w-2.5 h-2.5" />
                              )}
                              {it.direction}
                            </span>
                          </div>
                          <div className="text-right shrink-0 font-mono tabular-nums">
                            <div className="text-xs font-medium text-slate-100">
                              {cur}{it.price.toFixed(2)}
                            </div>
                            <div
                              className={`text-[10px] font-medium ${
                                it.changePct >= 0 ? 'text-[#26a69a]' : 'text-[#ef5350]'
                              }`}
                            >
                              {it.changePct >= 0 ? '+' : ''}
                              {it.changePct.toFixed(2)}%
                            </div>
                          </div>
                        </div>
                        <div className="text-[9.5px] text-slate-400 truncate mt-0.5">{it.name}</div>
                        {/* Hacim artış oranı + fizik gücü + hedef */}
                        <div className="mt-1.5 grid grid-cols-3 gap-1 text-[9px] font-mono tabular-nums">
                          <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-orange-500/25">
                            <div className="text-[8px] font-sans text-slate-500">Hacim Artışı</div>
                            <div className="text-orange-300 font-semibold">
                              +%{it.volIncreasePct.toFixed(0)} ({it.volRatio.toFixed(1)}x)
                            </div>
                          </div>
                          <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
                            <div className="text-[8px] font-sans text-slate-500 flex items-center gap-0.5">
                              <Gauge className="w-2.5 h-2.5" /> Kuvvet
                            </div>
                            <div className="text-slate-200 font-semibold">
                              {it.force.toFixed(1)} · {it.forceLabel}
                            </div>
                          </div>
                          <div className="bg-[#0f131d] rounded px-1.5 py-1 border border-[#2a2e39]">
                            <div className="text-[8px] font-sans text-slate-500">Hedef Tahmini</div>
                            <div className={up ? 'text-[#26a69a] font-semibold' : 'text-[#ef5350] font-semibold'}>
                              {cur}{it.targetPrice.toFixed(2)} ({up ? '+' : ''}
                              {it.projectedMovePct.toFixed(1)}%)
                            </div>
                          </div>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[9px] font-mono text-slate-400 tabular-nums">
                          <span>Giriş {cur}{it.entry.toFixed(2)}</span>
                          <span className="text-[#ef5350]">Stop {cur}{it.stopLoss.toFixed(2)}</span>
                          <span className="text-[#26a69a]">TP1 {cur}{it.tp1.toFixed(2)}</span>
                          <span className="text-[#26a69a]">TP2 {cur}{it.tp2.toFixed(2)}</span>
                          <span>Momentum {it.momentumPct >= 0 ? '+' : ''}{it.momentumPct.toFixed(1)}%</span>
                          <span>AI %{it.confidence}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            /* Normal liste */
            <div className="flex-1 overflow-y-auto divide-y divide-[#2a2e39]/50">
              {loading && !items.length ? (
                <div className="p-4 space-y-2.5">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="h-11 rounded bg-[#1e222d] animate-pulse" />
                  ))}
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {group === 'custom'
                    ? 'Takip listeniz boş. Yukarıdaki arama kutusundan hisse/ETF ekleyin.'
                    : 'Bu filtrede sonuç bulunamadı.'}
                </div>
              ) : (
                filteredItems.map((item) => {
                  const active = item.symbol === activeSymbol;
                  const isCatalog = Boolean(item.catalog);
                  const up = item.changePct >= 0;
                  return (
                    <div
                      key={item.symbol}
                      onClick={() => onSelect(item.symbol)}
                      className={`w-full text-left px-3 py-2.5 transition flex items-center justify-between gap-2 cursor-pointer ${
                        active
                          ? 'bg-[#2962ff]/15 border-l-2 border-l-[#2962ff]'
                          : 'hover:bg-[#1b2030] border-l-2 border-l-transparent'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-xs text-white">{item.symbol}</span>
                          {!isCatalog && (
                            <span
                              className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                item.direction === 'LONG'
                                  ? 'bg-[#26a69a]/20 text-[#26a69a]'
                                  : item.direction === 'SHORT'
                                    ? 'bg-[#ef5350]/20 text-[#ef5350]'
                                    : 'bg-slate-600/25 text-slate-300'
                              }`}
                            >
                              {item.direction === 'LONG' ? (
                                <TrendingUp className="w-2.5 h-2.5" />
                              ) : item.direction === 'SHORT' ? (
                                <TrendingDown className="w-2.5 h-2.5" />
                              ) : (
                                <Minus className="w-2.5 h-2.5" />
                              )}
                              {item.direction}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                          {item.name}
                          {!isCatalog && ` · Güven %${item.confidence}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isCatalog ? (
                          <span className="text-[9px] text-[#60a5fa]">Grafik →</span>
                        ) : (
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-xs font-medium text-slate-100">
                            {getCurrencySymbol(item.symbol)}{item.price.toFixed(2)}
                          </div>
                          <div
                            className={`text-[10px] font-medium ${
                              up ? 'text-[#26a69a]' : 'text-[#ef5350]'
                            }`}
                          >
                            {up ? '+' : ''}
                            {item.changePct.toFixed(2)}%
                          </div>
                        </div>
                        )}
                        {group === 'custom' && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              removeFromCustom(item.symbol);
                            }}
                            title="Listeden çıkar"
                            className="p-1 rounded text-slate-500 hover:text-[#ef5350] hover:bg-[#1e222d] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}
    </aside>
  );
}
