import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Search,
  RefreshCw,
  CandlestickChart,
  Database,
  Wifi,
  WifiOff,
  SlidersHorizontal,
  Plus,
  Check,
  X,
  Sparkles,
  ListFilter,
  Download,
  Radar,
} from 'lucide-react';
import TradingChart from './components/TradingChart';
import WatchlistPanel from './components/WatchlistPanel';
import AIAnalysisPanel from './components/AIAnalysisPanel';
import TaramaPanel from './components/TaramaPanel';
import { getCurrencySymbol } from './currency';
import type {
  IntervalKey,
  MarketResponse,
  OscillatorKey,
  SearchQuote,
  WatchlistGroup,
  WatchlistItem,
} from './types';

const INTERVALS: { key: IntervalKey; label: string }[] = [
  { key: '15m', label: '15D' },
  { key: '1h', label: '1S' },
  { key: '4h', label: '4S' },
  { key: '1d', label: '1G' },
  { key: '1wk', label: '1H' },
];

// Seçilen ayarı tarayıcıda saklar; sayfa yenilense bile son seçim açılır
function usePersistedState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch {
      // ignore
    }
    return initial;
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore
    }
  }, [key, value]);
  return [value, setValue] as const;
}

export default function App() {
  const [symbol, setSymbol] = useState('NVDA');
  const [interval, setInterval] = useState<IntervalKey>('1d');
  const [market, setMarket] = useState<MarketResponse | null>(null);
  const [loadingMarket, setLoadingMarket] = useState(true);
  const [errorMarket, setErrorMarket] = useState<string | null>(null);

  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [loadingWatchlist, setLoadingWatchlist] = useState(true);
  const [watchlistGroup, setWatchlistGroup] = useState<WatchlistGroup>('stocks');
  const [customSymbols, setCustomSymbols] = useState<Set<string>>(new Set());
  const [togglingCustom, setTogglingCustom] = useState(false);

  const loadCustomSymbols = useCallback(async () => {
    try {
      const res = await fetch('/api/watchlist/custom');
      if (res.ok) {
        const j = await res.json();
        setCustomSymbols(new Set((j.items || []).map((it: { symbol: string }) => it.symbol)));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadCustomSymbols();
  }, [loadCustomSymbols]);

  // Grafik gösterge anahtarları — son seçimler hatırlanır (localStorage)
  const [showEMA20, setShowEMA20] = usePersistedState('as.showEMA20', true);
  const [showEMA50, setShowEMA50] = usePersistedState('as.showEMA50', true);
  const [showEMA200, setShowEMA200] = usePersistedState('as.showEMA200', true);
  const [showBB, setShowBB] = usePersistedState('as.showBB', false);
  const [showIchimoku, setShowIchimoku] = usePersistedState('as.showIchimoku', false);
  const [showPSAR, setShowPSAR] = usePersistedState('as.showPSAR', true);
  const [showVWAP, setShowVWAP] = usePersistedState('as.showVWAP', true);
  const [showPlanLines, setShowPlanLines] = usePersistedState('as.showPlanLines', true);
  const [showMarkers, setShowMarkers] = usePersistedState('as.showMarkers', true);
  const [showEngulf, setShowEngulf] = usePersistedState('as.showEngulf', true);
  const [showElliott, setShowElliott] = usePersistedState('as.showElliott', true);
  const [showFib, setShowFib] = usePersistedState('as.showFib', true);
  const [showSR, setShowSR] = usePersistedState('as.showSR', true);
  const [showSuperTrend, setShowSuperTrend] = usePersistedState('as.showSuperTrend', true);
  const [showLinReg, setShowLinReg] = usePersistedState('as.showLinReg', true);
  const [showDivergence, setShowDivergence] = usePersistedState('as.showDivergence', true);
  const [oscillator, setOscillator] = usePersistedState<OscillatorKey>('as.oscillator', 'rsi');
  const [mobileTab, setMobileTab] = useState<'chart' | 'ai' | 'watchlist'>('chart');
  const [view, setView] = useState<'terminal' | 'taramalar'>('terminal');
  const [installPrompt, setInstallPrompt] = useState<
    (Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }) | null
  >(null);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(
        e as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
      );
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  // Canlı Yahoo arama
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchQuote[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const fetchMarket = useCallback(
    async (sym: string, iv: IntervalKey, forceRefresh = false) => {
      setLoadingMarket(true);
      setErrorMarket(null);
      // Başka hisse/zaman dilimine geçildiyse eski grafiği bekletme; yükleme ekranına geç
      setMarket((prev) => (prev && prev.symbol === sym && prev.interval === iv ? prev : null));
      try {
        const qs = new URLSearchParams({
          symbol: sym,
          interval: iv,
          ...(forceRefresh ? { refresh: '1' } : {}),
        });
        const res = await fetch(`/api/market?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Veri alınamadı');
        setMarket(data);
      } catch (err) {
        setErrorMarket(err instanceof Error ? err.message : 'Bağlantı hatası');
      } finally {
        setLoadingMarket(false);
      }
    },
    []
  );

  const fetchWatchlist = useCallback(async (iv: IntervalKey, grp: WatchlistGroup) => {
    setLoadingWatchlist(true);
    const CHUNK = 8;
    const buildUrl = (offset: number, limit: number) =>
      `/api/watchlist?interval=${encodeURIComponent(iv)}&group=${encodeURIComponent(grp)}&offset=${offset}&limit=${limit}`;
    const fetchChunk = async (offset: number, limit: number) => {
      const res = await fetch(buildUrl(offset, limit));
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.items)) throw new Error(data.error || 'Liste alınamadı');
      return data as { items: WatchlistItem[]; total?: number };
    };
    try {
      const first = await fetchChunk(0, CHUNK);
      const total = first.total ?? first.items.length;
      const items: WatchlistItem[] = [...first.items];
      const offsets: number[] = [];
      for (let off = CHUNK; off < total; off += CHUNK) offsets.push(off);
      let idx = 0;
      await Promise.all(
        Array.from({ length: Math.min(4, offsets.length) }, async () => {
          while (idx < offsets.length) {
            const off = offsets[idx++];
            const limit = Math.min(CHUNK, total - off);
            try {
              const part = await fetchChunk(off, limit);
              items.push(...part.items);
            } catch {
              // eksik parça atlanır, diğerleri yüklenmeye devam eder
            }
          }
        })
      );
      setWatchlist(items);
    } catch {
      setWatchlist([]);
    } finally {
      setLoadingWatchlist(false);
    }
  }, []);

  useEffect(() => {
    fetchMarket(symbol, interval, false);
  }, [symbol, interval, fetchMarket]);

  useEffect(() => {
    fetchWatchlist(interval, watchlistGroup);
  }, [interval, watchlistGroup, fetchWatchlist]);

  // Yahoo Finance sembol arama (debounce)
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        const data = await res.json();
        if (res.ok && Array.isArray(data.quotes)) {
          setSearchResults(data.quotes);
          setSearchOpen(true);
        }
      } catch {
        // ignore
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Dışarı tıklayınca arama dropdown kapat
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchQuery.trim().toUpperCase();
    if (!cleaned) return;
    setSymbol(cleaned);
    setSearchQuery('');
    setSearchOpen(false);
  };

  const toggleIndicator = (
    key:
    | 'ema20'
    | 'ema50'
    | 'ema200'
    | 'vwap'
    | 'bb'
    | 'ichimoku'
    | 'psar'
    | 'elliott'
    | 'fib'
    | 'sr'
    | 'supertrend'
    | 'linreg'
    | 'divergence'
  ) => {
    if (key === 'divergence') {
      setShowDivergence((v) => !v);
      return;
    }
    if (key === 'linreg') {
      setShowLinReg((v) => !v);
      return;
    }
    if (key === 'supertrend') {
      setShowSuperTrend((v) => !v);
      return;
    }
    if (key === 'elliott') {
      setShowElliott((v) => !v);
      return;
    }
    if (key === 'fib') {
      setShowFib((v) => !v);
      return;
    }
    if (key === 'sr') {
      setShowSR((v) => !v);
      return;
    }
    if (key === 'ema20') setShowEMA20((v) => !v);
    else if (key === 'ema50') setShowEMA50((v) => !v);
    else if (key === 'ema200') setShowEMA200((v) => !v);
    else if (key === 'vwap') setShowVWAP((v) => !v);
    else if (key === 'bb') setShowBB((v) => !v);
    else if (key === 'ichimoku') setShowIchimoku((v) => !v);
    else if (key === 'psar') setShowPSAR((v) => !v);
  };

  const syncLabel = (() => {
    const mode = market?.syncInfo?.mode;
    const fetched = market?.syncInfo?.fetchedBars ?? 0;
    const total = market?.syncInfo?.totalBars ?? 0;
    if (mode === 'incremental') return `Artımlı +${fetched} mum (Toplam ${total})`;
    if (mode === 'cached') return `Önbellekten (${total} mum)`;
    if (mode === 'full') return `İlk indirme (${total} mum)`;
    if (mode === 'simulated') return `Simülasyon (${total} mum)`;
    return 'Hazır';
  })();

  const isLive = market?.source === 'yahoo-live';
  const isUp = (market?.meta.changePct ?? 0) >= 0;

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0d1017] text-[#d1d4dc] lg:overflow-hidden overflow-x-hidden">
      {/* Üst Terminal Barı */}
      <header className="shrink-0 bg-[#131722] border-b border-[#2a2e39] px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
        {/* Sol: Logo + Arama */}
        <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-md bg-gradient-to-br from-[#2962ff] to-[#26a69a] flex items-center justify-center shadow">
              <CandlestickChart className="w-4 h-4 text-white" />
            </div>
            <div className="leading-tight">
              <div className="text-xs font-bold text-white tracking-tight">FinHub AI</div>
              <div className="text-[9px] text-slate-400">TradingView · AI Terminal</div>
            </div>
          </div>

          {/* Ana sekmeler: Terminal / Taramalar */}
          <div className="hidden sm:flex items-center bg-[#0f131d] border border-[#2a2e39] rounded-md p-0.5 shrink-0">
            <button
              onClick={() => setView('terminal')}
              className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded transition cursor-pointer ${
                view === 'terminal'
                  ? 'bg-[#2962ff] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <CandlestickChart className="w-3 h-3" />
              Terminal
            </button>
            <button
              onClick={() => setView('taramalar')}
              className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded transition cursor-pointer ${
                view === 'taramalar'
                  ? 'bg-[#2962ff] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Radar className="w-3 h-3" />
              Taramalar
            </button>
          </div>

          {/* Sembol arama */}
          <div ref={searchBoxRef} className="relative flex-1 min-w-0 sm:flex-none">
            <form onSubmit={handleSearchSubmit} className="flex items-center">
              <div className="relative w-full">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
                  placeholder="Hisse Ara (AAPL, THYAO...)"
                  className="w-full sm:w-64 bg-[#0f131d] border border-[#2a2e39] rounded-md pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2962ff]"
                />
              </div>
            </form>
            {searchOpen && searchResults.length > 0 && (
              <div className="absolute left-0 top-full mt-1 w-72 max-w-[calc(100vw-1.5rem)] bg-[#131722] border border-[#2a2e39] rounded-md shadow-xl z-50 overflow-hidden">
                {searchResults.map((q) => (
                  <button
                    key={q.symbol}
                    onClick={() => {
                      setSymbol(q.symbol);
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-[#1e222d] flex items-center justify-between gap-2 border-b border-[#2a2e39]/40 last:border-0 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">{q.symbol}</div>
                      <div className="text-[10px] text-slate-400 truncate">{q.name}</div>
                    </div>
                    <span className="text-[9px] font-mono text-slate-400 shrink-0 px-1.5 py-0.5 rounded bg-[#0f131d]">
                      {q.exchange}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Orta: Aktif Fiyat Özeti */}
        {market && (
          <div className="hidden md:flex items-center gap-4 px-3 py-1 rounded bg-[#0f131d] border border-[#2a2e39]/80">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-white">{market.symbol}</span>
                <span className="text-[10px] text-slate-400 truncate max-w-[140px]">
                  {market.meta.shortName}
                </span>
              </div>
            </div>
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-sm font-bold text-white">
                {getCurrencySymbol(market.symbol, market.meta.currency)}
                {market.meta.price.toFixed(2)}
              </span>
              <span
                className={`text-xs font-semibold ${isUp ? 'text-[#26a69a]' : 'text-[#ef5350]'}`}
              >
                {isUp ? '+' : ''}
                {market.meta.change.toFixed(2)} ({isUp ? '+' : ''}
                {market.meta.changePct.toFixed(2)}%)
              </span>
            </div>
          </div>
        )}

        {/* Sağ: Zaman Dilimi + Veri Kaynağı + Artımlı Yenile */}
        <div className="flex items-center gap-2 flex-wrap">
          {installPrompt && (
            <button
              onClick={async () => {
                await installPrompt.prompt();
                await installPrompt.userChoice;
                setInstallPrompt(null);
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#26a69a]/20 hover:bg-[#26a69a]/30 border border-[#26a69a]/50 text-[#26a69a] text-[10px] font-semibold transition cursor-pointer"
              title="Telefon veya masaüstüne uygulama olarak kur"
            >
              <Download className="w-3 h-3" />
              <span>Kur</span>
            </button>
          )}
          <div className="flex items-center bg-[#0f131d] border border-[#2a2e39] rounded-md p-0.5">
            {INTERVALS.map((iv) => (
              <button
                key={iv.key}
                onClick={() => setInterval(iv.key)}
                className={`px-2 py-1 text-[11px] font-semibold rounded transition cursor-pointer ${
                  interval === iv.key
                    ? 'bg-[#2962ff] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {iv.label}
              </button>
            ))}
          </div>

          <div
            title={
              market?.fallbackReason
                ? market.fallbackReason
                : `Yahoo Finance Artımlı Senkronizasyon (${syncLabel})`
            }
            className={`hidden sm:flex items-center gap-1.5 text-[10px] px-2 py-1 rounded border ${
              isLive
                ? 'border-[#26a69a]/40 bg-[#26a69a]/10 text-[#26a69a]'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
            }`}
          >
            {isLive ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            <span>{isLive ? 'Yahoo Canlı' : 'Simülasyon'}</span>
            <span className="text-slate-400 flex items-center gap-0.5 border-l border-[#2a2e39] pl-1.5">
              <Database className="w-2.5 h-2.5" />
              {syncLabel}
            </span>
          </div>

          <button
            onClick={() => fetchMarket(symbol, interval, true)}
            title="Sadece yeni mumları kaldığı yerden çek"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] text-[11px] font-medium text-white transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingMarket ? 'animate-spin text-[#2962ff]' : ''}`} />
            <span className="hidden sm:inline">Güncelle</span>
          </button>
        </div>
      </header>

      {/* Grafik Gösterge Araç Çubuğu */}
      {view === 'terminal' && (
      <div className="shrink-0 bg-[#0f131d] border-b border-[#2a2e39] px-3 py-1.5 flex items-center gap-2 overflow-x-auto text-[11px]">
        <div className="flex items-center gap-1 text-slate-400 mr-1 shrink-0">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="font-medium">Göstergeler:</span>
        </div>
        <ToggleChip active={showEMA20} onClick={() => setShowEMA20((v) => !v)} color="amber" label="EMA 20" />
        <ToggleChip active={showEMA50} onClick={() => setShowEMA50((v) => !v)} color="blue" label="EMA 50" />
        <ToggleChip active={showEMA200} onClick={() => setShowEMA200((v) => !v)} color="purple" label="EMA 200" />
        <ToggleChip active={showBB} onClick={() => setShowBB((v) => !v)} color="slate" label="Bollinger" />
        <ToggleChip active={showVWAP} onClick={() => setShowVWAP((v) => !v)} color="blue" label="VWAP" />
        <ToggleChip active={showIchimoku} onClick={() => setShowIchimoku((v) => !v)} color="purple" label="Ichimoku" />
        <ToggleChip active={showPSAR} onClick={() => setShowPSAR((v) => !v)} color="teal" label="Parabolic SAR" />
        <span className="h-4 w-px bg-[#2a2e39] mx-0.5 shrink-0" />
        <ToggleChip active={showPlanLines} onClick={() => setShowPlanLines((v) => !v)} color="emerald" label="AI Giriş / SL / TP" />
        <ToggleChip active={showMarkers} onClick={() => setShowMarkers((v) => !v)} color="teal" label="LONG / SHORT Okları" />
        <ToggleChip active={showEngulf} onClick={() => setShowEngulf((v) => !v)} color="emerald" label="Engulf Bull/Bear" />
        <ToggleChip active={showElliott} onClick={() => setShowElliott((v) => !v)} color="amber" label="Elliott Wave" />
        <ToggleChip active={showFib} onClick={() => setShowFib((v) => !v)} color="amber" label="Auto Fibonacci" />
        <ToggleChip active={showSR} onClick={() => setShowSR((v) => !v)} color="teal" label="Destek / Direnç" />
        <ToggleChip active={showSuperTrend} onClick={() => setShowSuperTrend((v) => !v)} color="emerald" label="SuperTrend" />
        <ToggleChip active={showLinReg} onClick={() => setShowLinReg((v) => !v)} color="blue" label="Lineer Regresyon" />
        <ToggleChip active={showDivergence} onClick={() => setShowDivergence((v) => !v)} color="amber" label="Divergence V4" />
      </div>
      )}

      {/* Taramalar sekmesi: EMA Pro v2 tarama sonuçları */}
      {view === 'taramalar' ? (
        <main className="flex-1 min-h-0 p-2 sm:p-2.5 overflow-hidden">
          <TaramaPanel
            activeSymbol={symbol}
            onSelect={(sym) => {
              setSymbol(sym);
              setView('terminal');
              setMobileTab('chart');
            }}
          />
        </main>
      ) : (
      /* Ana 3 Sütunlu TradingView Yerleşimi (mobilde alt tab bar ile tam ekran sekmeler) */
      <main className="flex-1 min-h-0 p-2 sm:p-2.5 grid grid-cols-1 lg:grid-cols-[240px_1fr_345px] gap-2.5 overflow-hidden">
        {/* Sol: Watchlist & AI Tarayıcı */}
        <div
          className={`${
            mobileTab === 'watchlist' ? 'block' : 'hidden'
          } lg:block h-full overflow-hidden`}
        >
          <WatchlistPanel
            items={watchlist}
            activeSymbol={symbol}
            loading={loadingWatchlist}
            group={watchlistGroup}
            onGroupChange={(g) => {
              if (g !== watchlistGroup) {
                setWatchlist([]);
                setWatchlistGroup(g);
              }
            }}
            onSelect={(sym) => {
              setSymbol(sym);
              setMobileTab('chart');
            }}
            onRefresh={() => fetchWatchlist(interval, watchlistGroup)}
          />
        </div>

        {/* Orta: TradingView Lightweight Charts */}
        <div
          className={`${
            mobileTab === 'chart' ? 'block' : 'hidden'
          } lg:block h-full min-h-[420px] overflow-hidden`}
        >
          {errorMarket && !market ? (
            <div className="h-full bg-[#131722] border border-[#2a2e39] rounded-lg flex flex-col items-center justify-center p-6 text-center">
              <p className="text-sm text-[#ef5350] font-medium mb-2">{errorMarket}</p>
              <button
                onClick={() => fetchMarket(symbol, interval, true)}
                className="px-3 py-1.5 rounded bg-[#2962ff] text-white text-xs font-semibold cursor-pointer"
              >
                Tekrar Dene
              </button>
            </div>
          ) : !market ? (
            <div className="h-full bg-[#131722] border border-[#2a2e39] rounded-lg flex items-center justify-center text-xs text-slate-400">
              <RefreshCw className="w-4 h-4 animate-spin mr-2 text-[#2962ff]" />
              Yahoo Finance verileri ve TradingView grafiği yükleniyor...
            </div>
          ) : (
            <div className="relative h-full">
              <TradingChart
                symbol={market.symbol}
                name={market.meta.shortName}
                interval={market.interval}
                candles={market.candles}
                analysis={market.analysis}
                showEMA20={showEMA20}
                showEMA50={showEMA50}
                showEMA200={showEMA200}
                showBB={showBB}
                showVWAP={showVWAP}
                showIchimoku={showIchimoku}
                showPSAR={showPSAR}
                showPlanLines={showPlanLines}
                showMarkers={showMarkers}
                showEngulf={showEngulf}
                showElliott={showElliott}
                showFib={showFib}
                showSR={showSR}
                showSuperTrend={showSuperTrend}
                showLinReg={showLinReg}
                showDivergence={showDivergence}
                oscillator={oscillator}
                onOscillatorChange={setOscillator}
                onToggleIndicator={toggleIndicator}
              />
              {/* Grafik üstü kutu: açık sembolü Listem'e ekle / Listem'den çıkar */}
              <div className="absolute top-2 right-2 lg:right-[84px] z-20 flex items-center gap-1.5 bg-[#131722]/90 backdrop-blur border border-[#2a2e39] rounded-md pl-2 pr-1 py-1 shadow-lg">
                <span className="hidden sm:inline text-[10px] font-mono font-semibold text-slate-200 max-w-[90px] truncate">
                  {market.symbol}
                </span>
                {customSymbols.has(market.symbol) ? (
                  <>
                    <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#26a69a]/20 border border-[#26a69a]/40 text-[10px] font-semibold text-[#26a69a]">
                      <Check className="w-3 h-3" /> Listede
                    </span>
                    <button
                      onClick={async () => {
                        if (togglingCustom) return;
                        setTogglingCustom(true);
                        try {
                          const sym = market.symbol;
                          const res = await fetch(`/api/watchlist/custom/${encodeURIComponent(sym)}`, {
                            method: 'DELETE',
                          });
                          if (res.ok) {
                            setCustomSymbols((prev) => {
                              const next = new Set(prev);
                              next.delete(sym);
                              return next;
                            });
                            if (watchlistGroup === 'custom') fetchWatchlist(interval, 'custom');
                          }
                        } catch {
                          // ignore
                        } finally {
                          setTogglingCustom(false);
                        }
                      }}
                      disabled={togglingCustom}
                      title="Listem'den çıkar"
                      className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#ef5350]/15 hover:bg-[#ef5350]/30 border border-[#ef5350]/50 disabled:opacity-60 text-[10px] font-semibold text-[#ef5350] transition cursor-pointer"
                    >
                      <X className="w-3 h-3" /> <span className="hidden sm:inline">Listemden </span>Çıkar
                    </button>
                  </>
                ) : (
                  <button
                    onClick={async () => {
                      if (togglingCustom) return;
                      setTogglingCustom(true);
                      try {
                        const sym = market.symbol;
                        const res = await fetch('/api/watchlist/custom', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ symbol: sym, name: market.meta.shortName }),
                        });
                        if (res.ok) {
                          setCustomSymbols((prev) => new Set(prev).add(sym));
                          if (watchlistGroup === 'custom') fetchWatchlist(interval, 'custom');
                        }
                      } catch {
                        // ignore
                      } finally {
                        setTogglingCustom(false);
                      }
                    }}
                    disabled={togglingCustom}
                    title="Listem'e ekle"
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#2962ff] hover:bg-[#1f52d6] disabled:opacity-60 text-[10px] font-semibold text-white transition cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> <span className="hidden sm:inline">Listeye </span>Ekle
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sağ: AI Pozisyon Tahmin & Analiz Paneli */}
        <div
          className={`${
            mobileTab === 'ai' ? 'block' : 'hidden'
          } lg:block h-full overflow-hidden`}
        >
          {market ? (
            <AIAnalysisPanel
              analysis={market.analysis}
              symbol={market.symbol}
              interval={market.interval}
              performance={market.performance}
              currency={market.meta.currency}
            />
          ) : (
            <div className="h-full bg-[#131722] border border-[#2a2e39] rounded-lg animate-pulse" />
          )}
        </div>
      </main>
      )}

      {/* Mobil Alt Tab Bar (iOS & Android PWA Native His) */}
      <nav className="lg:hidden shrink-0 bg-[#131722] border-t border-[#2a2e39] grid grid-cols-4 pb-[env(safe-area-inset-bottom)]">
        <button
          onClick={() => {
            setView('terminal');
            setMobileTab('chart');
          }}
          className={`flex flex-col items-center justify-center py-2 text-[10px] font-medium transition cursor-pointer ${
            view === 'terminal' && mobileTab === 'chart' ? 'text-[#2962ff]' : 'text-slate-400'
          }`}
        >
          <CandlestickChart className="w-4 h-4 mb-0.5" />
          Grafik
        </button>
        <button
          onClick={() => {
            setView('terminal');
            setMobileTab('ai');
          }}
          className={`flex flex-col items-center justify-center py-2 text-[10px] font-medium transition cursor-pointer ${
            view === 'terminal' && mobileTab === 'ai' ? 'text-[#2962ff]' : 'text-slate-400'
          }`}
        >
          <Sparkles className="w-4 h-4 mb-0.5" />
          AI Tahmin
        </button>
        <button
          onClick={() => {
            setView('terminal');
            setMobileTab('watchlist');
          }}
          className={`flex flex-col items-center justify-center py-2 text-[10px] font-medium transition cursor-pointer ${
            view === 'terminal' && mobileTab === 'watchlist' ? 'text-[#2962ff]' : 'text-slate-400'
          }`}
        >
          <ListFilter className="w-4 h-4 mb-0.5" />
          Piyasa
        </button>
        <button
          onClick={() => setView('taramalar')}
          className={`flex flex-col items-center justify-center py-2 text-[10px] font-medium transition cursor-pointer ${
            view === 'taramalar' ? 'text-[#2962ff]' : 'text-slate-400'
          }`}
        >
          <Radar className="w-4 h-4 mb-0.5" />
          Taramalar
        </button>
      </nav>
    </div>
  );
}

function ToggleChip({
  active,
  onClick,
  label,
  color,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  color: 'amber' | 'blue' | 'purple' | 'slate' | 'emerald' | 'teal';
}) {
  const activeStyles: Record<string, string> = {
    amber: 'bg-amber-500/15 text-amber-300 border-amber-500/50',
    blue: 'bg-blue-500/15 text-blue-300 border-blue-500/50',
    purple: 'bg-purple-500/15 text-purple-300 border-purple-500/50',
    slate: 'bg-slate-500/20 text-slate-200 border-slate-400/50',
    emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/50',
    teal: 'bg-[#26a69a]/15 text-[#26a69a] border-[#26a69a]/50',
  };
  return (
    <button
      onClick={onClick}
      className={`shrink-0 px-2 py-0.5 rounded border text-[10.5px] font-medium transition cursor-pointer ${
        active
          ? activeStyles[color]
          : 'bg-transparent text-slate-400 border-[#2a2e39] hover:text-slate-200'
      }`}
    >
      {label}
    </button>
  );
}
