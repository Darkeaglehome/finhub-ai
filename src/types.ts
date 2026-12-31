export type Direction = 'LONG' | 'SHORT' | 'NÖTR';
export type IntervalKey = '15m' | '1h' | '4h' | '1d' | '1wk';
export type WatchlistGroup =
  | 'stocks'
  | 'etf'
  | 'commodities'
  | 'indices'
  | 'indices_us'
  | 'indices_eu'
  | 'indices_asia'
  | 'indices_sa'
  | 'indices_africa'
  | 'indices_oceania'
  | 'indices_other'
  | 'indices_misc'
  | 'rates'
  | 'forex'
  | 'crypto'
  | 'bist30'
  | 'bist100'
  | 'bist500'
  | 'bist'
  | 'global'
  | 'custom';
export type OscillatorKey =
  | 'rsi'
  | 'macd'
  | 'stochrsi'
  | 'cmf'
  | 'stoch'
  | 'obv'
  | 'netvol'
  | 'atr'
  | 'zscore'
  | 'vortex'
  | 'adx'
  | 'ao';

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LinePoint {
  time: number;
  value: number;
}

export interface HistPoint {
  time: number;
  value: number;
  color: string;
}

export interface SignalItem {
  name: string;
  value: string;
  signal: Direction;
  bias: number;
  weight: number;
  note: string;
}

export interface SRLevel {
  price: number;
  strength: number;
}

export interface ChartMarker {
  time: number;
  position: 'aboveBar' | 'belowBar';
  color: string;
  shape: 'arrowUp' | 'arrowDown';
  text: string;
}

export interface TahtaciData {
  phase: 'TOPLAMA' | 'DAĞITMA' | 'NÖTR';
  score: number;
  confidence: number;
  accumulatedPct: number;
  heldPct: number;
  distributionPct: number;
  dominance?: 'GÜÇLÜ' | 'ORTA' | 'ZAYIF';
  lookback: number;
  lookbackDays?: number;
  turnover: number;
  floatShares?: number | null;
  floatEstimated?: boolean;
  moneyFlowRatio: number;
  obvRatio: number;
  netVolume?: number;
  netVolumeRatio?: number;
  upVolShare: number;
  absorption: number;
  distributionPressure?: number;
  rangePosition: number;
  summary: string;
}

export interface AnalysisData {
  symbol: string;
  interval: IntervalKey;
  direction: Direction;
  confidence: number;
  score: number;
  regime: string;
  price: number;
  atr: number;
  atrPct: number;
  rsi: number;
  macd: {
    line: number;
    signal: number;
    histogram: number;
  };
  adx: {
    value: number;
    plusDI: number;
    minusDI: number;
  };
  stochRsi: {
    k: number;
    d: number;
  };
  ichimoku: {
    tenkan: number | null;
    kijun: number | null;
    spanA: number | null;
    spanB: number | null;
  };
  vwap: number | null;
  cmf: number;
  obv: number;
  psar: number | null;
  zScore: number;
  vortex: {
    plus: number;
    minus: number;
  };
  superTrend: number | null;
  superTrendDir: 'up' | 'down';
  awesomeOscillator: number;
  linreg: {
    slope: number;
    changePct?: number;
    trend: 'up' | 'down';
  } | null;
  counts: {
    bullish: number;
    bearish: number;
    neutral: number;
  };
  plan: {
    entry: number;
    stopLoss: number;
    tp1: number;
    tp2: number;
    tp3: number;
    riskReward: number;
    stopPct: number;
    tp1Pct: number;
    tp2Pct: number;
    tp3Pct: number;
  };
  supports: SRLevel[];
  resistances: SRLevel[];
  fibonacci: {
    high: number;
    low: number;
    trend: 'up' | 'down';
    levels: { ratio: number; price: number }[];
  } | null;
  signals: SignalItem[];
  tahtaci?: TahtaciData | null;
  summary: string;
  reasoning: string[];
  disclaimer: string;
  indicators: {
    ema20: LinePoint[];
    ema50: LinePoint[];
    ema200: LinePoint[];
    bbUpper: LinePoint[];
    bbMiddle: LinePoint[];
    bbLower: LinePoint[];
    rsi: LinePoint[];
    macdLine: LinePoint[];
    macdSignal: LinePoint[];
    macdHist: HistPoint[];
    stochRsiK: LinePoint[];
    stochRsiD: LinePoint[];
    stochK: LinePoint[];
    stochD: LinePoint[];
    cmf: LinePoint[];
    obv: LinePoint[];
    netVolume: HistPoint[];
    adx: LinePoint[];
    vwap: LinePoint[];
    ichimokuTenkan: LinePoint[];
    ichimokuKijun: LinePoint[];
    ichimokuSpanA: LinePoint[];
    ichimokuSpanB: LinePoint[];
    psar: LinePoint[];
    elliottLine: LinePoint[];
    atr: LinePoint[];
    zscore: LinePoint[];
    vortexPlus: LinePoint[];
    vortexMinus: LinePoint[];
    linregCenter: LinePoint[];
    linregUpper: LinePoint[];
    linregLower: LinePoint[];
    awesomeOscillator: HistPoint[];
    supertrendUp: LinePoint[];
    supertrendDown: LinePoint[];
  };
  divergenceV4?: {
    lines: {
      time1: number;
      price1: number;
      time2: number;
      price2: number;
      color: string;
      dashed: boolean;
    }[];
    labels: ChartMarker[];
  };
  markers: ChartMarker[];
  engulfMarkers: ChartMarker[];
  elliottMarkers: ChartMarker[];
  generatedAt: string;
}

export interface PerformanceData {
  daily: number | null;
  monthly: number | null;
  threeMonth: number | null;
  sixMonth: number | null;
  yearly: number | null;
}

export interface SyncInfo {
  mode: 'full' | 'incremental' | 'cached' | 'simulated' | string;
  fetchedBars: number;
  totalBars: number;
  lastCandleTime: number;
  updatedAt: string;
}

export interface MarketResponse {
  symbol: string;
  interval: IntervalKey;
  source: 'yahoo-live' | 'simulated' | string;
  fallbackReason?: string | null;
  syncInfo?: SyncInfo;
  meta: {
    currency: string;
    exchangeName: string;
    shortName: string;
    price: number;
    prevClose: number;
    change: number;
    changePct: number;
    high24: number;
    low24: number;
  };
  candles: Candle[];
  analysis: AnalysisData;
  performance?: PerformanceData | null;
}

export interface WatchlistItem {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  changePct: number;
  direction: Direction;
  confidence: number;
  score: number;
  rsi: number;
  source: string;
  catalog?: boolean;
}

export interface SymbolSearchResult {
  symbol: string;
  name: string;
  exchange: string;
  type: 'STOCK' | 'ETF' | string;
}

export interface VolumeSurgeItem {
  symbol: string;
  name: string;
  sector: string;
  market: 'BIST' | 'YABANCI' | string;
  price: number;
  changePct: number;
  volume: number;
  avgVolume20: number;
  volRatio: number;
  volIncreasePct: number;
  momentumPct: number;
  momentum10Pct: number;
  momentumPullPct: number;
  force: number;
  forceLabel: string;
  atrPct: number;
  rsi: number;
  direction: Direction;
  confidence: number;
  entry: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  targetPrice: number;
  projectedMovePct: number;
  riskReward: number;
}

export interface SearchQuote {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
}

export type EmaScanStatus = 'AL' | 'SAT' | 'STOP' | 'POZİSYON' | 'NAKİT';

export interface EmaProSignal {
  type: 'AL' | 'SAT' | 'STOP';
  barsAgo: number;
  price: number;
  time: number;
}

export interface EmaProScanRow {
  symbol: string;
  name: string;
  sector?: string;
  market: string;
  price: number;
  changePct: number;
  status: EmaScanStatus;
  inPos: boolean;
  entryPrice: number | null;
  stopPrice: number | null;
  stopPct: number | null;
  highestHigh: number | null;
  barsHeld: number | null;
  ema9: number | null;
  ema21: number | null;
  ema50: number | null;
  vwma: number | null;
  trendUp: boolean;
  emaBull: boolean;
  volRatio: number;
  volOk: boolean;
  vwmaOk: boolean;
  lastSignal: EmaProSignal | null;
}

export interface EmaProScanResponse {
  market: string;
  interval: string;
  scanned: number;
  analyzed: number;
  rows: EmaProScanRow[];
  updatedAt: string;
}

export interface BistTaramaRow {
  symbol: string;
  name: string;
  market: string;
  price: number;
  changePct: number;
  volRatio: number;
  tlVol: number;
  tlAvg?: number;
  rsi: number | null;
  dipBarsAgo?: number;
  vwma?: number | null;
  superTrendUp: boolean;
  spike?: boolean;
  bullish?: boolean;
  status?: string;
}

export interface BistTaramaResponse {
  scan: 'alim' | 'satis' | 'hacim' | 'dip';
  group: string;
  interval: string;
  scanned: number;
  found: number;
  rows: BistTaramaRow[];
  updatedAt: string;
}
