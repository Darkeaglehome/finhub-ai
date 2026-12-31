import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createChart,
  ColorType,
  CrosshairMode,
  LineStyle,
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
  type IPriceLine,
} from 'lightweight-charts';
import { Sigma } from 'lucide-react';
import type { AnalysisData, Candle, IntervalKey, OscillatorKey } from '../types';

interface TradingChartProps {
  symbol: string;
  name: string;
  interval: IntervalKey;
  candles: Candle[];
  analysis: AnalysisData;
  showEMA20: boolean;
  showEMA50: boolean;
  showEMA200: boolean;
  showBB: boolean;
  showVWAP: boolean;
  showIchimoku: boolean;
  showPSAR: boolean;
  showPlanLines: boolean;
  showMarkers: boolean;
  showEngulf: boolean;
  showElliott: boolean;
  showFib: boolean;
  showSR: boolean;
  showSuperTrend: boolean;
  showLinReg: boolean;
  showDivergence: boolean;
  oscillator: OscillatorKey;
  onOscillatorChange: (v: OscillatorKey) => void;
  onToggleIndicator: (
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
  ) => void;
}

export default function TradingChart({
  symbol,
  name,
  interval,
  candles,
  analysis,
  showEMA20,
  showEMA50,
  showEMA200,
  showBB,
  showVWAP,
  showIchimoku,
  showPSAR,
  showPlanLines,
  showMarkers,
  showEngulf,
  showElliott,
  showFib,
  showSR,
  showSuperTrend,
  showLinReg,
  showDivergence,
  oscillator,
  onOscillatorChange,
  onToggleIndicator,
}: TradingChartProps) {
  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const oscContainerRef = useRef<HTMLDivElement | null>(null);
  const mainChartRef = useRef<IChartApi | null>(null);
  const oscChartRef = useRef<IChartApi | null>(null);

  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const ema20SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ema50SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ema200SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbUpperSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbMiddleSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbLowerSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const vwapSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ichTenkanRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ichKijunRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ichSpanARef = useRef<ISeriesApi<'Area'> | null>(null);
  const ichSpanBRef = useRef<ISeriesApi<'Area'> | null>(null);
  const linregURef = useRef<ISeriesApi<'Line'> | null>(null);
  const linregLRef = useRef<ISeriesApi<'Line'> | null>(null);
  const linregCRef = useRef<ISeriesApi<'Line'> | null>(null);
  const psarRef = useRef<ISeriesApi<'Line'> | null>(null);
  const elliottRef = useRef<ISeriesApi<'Line'> | null>(null);
  const stUpRef = useRef<ISeriesApi<'Line'> | null>(null);
  const stDownRef = useRef<ISeriesApi<'Line'> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const fibLinesRef = useRef<IPriceLine[]>([]);
  const srLinesRef = useRef<IPriceLine[]>([]);

  const lastCandle = candles[candles.length - 1];
  const [hovered, setHovered] = useState<Candle | null>(null);
  const [logScale, setLogScale] = useState<boolean>(() => {
    try {
      return localStorage.getItem('as.logScale') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('as.logScale', logScale ? '1' : '0');
    } catch {
      // ignore
    }
  }, [logScale]);

  // Ana grafik + serilerin ilk kurulumu
  useEffect(() => {
    if (!mainContainerRef.current) return;

    const chart = createChart(mainContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#131722' },
        textColor: '#9ca3af',
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(42, 46, 57, 0.55)' },
        horzLines: { color: 'rgba(42, 46, 57, 0.55)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#4b5563', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#2962ff' },
        horzLine: { color: '#4b5563', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#2962ff' },
      },
      rightPriceScale: {
        borderColor: '#2a2e39',
        scaleMargins: { top: 0.08, bottom: 0.24 },
      },
      timeScale: {
        borderColor: '#2a2e39',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: true,
      handleScale: true,
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#26a69a',
      downColor: '#ef5350',
      borderVisible: false,
      wickUpColor: '#26a69a',
      wickDownColor: '#ef5350',
    });

    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    const createOverlayLine = (color: string, width: 1 | 2 = 2, style: LineStyle = LineStyle.Solid) =>
      chart.addLineSeries({
        color,
        lineWidth: width,
        lineStyle: style,
        crosshairMarkerVisible: false,
        lastValueVisible: false,
        priceLineVisible: false,
      });

    const ema20Series = createOverlayLine('#f59e0b', 2);
    const ema50Series = createOverlayLine('#3b82f6', 2);
    const ema200Series = createOverlayLine('#a855f7', 2);
    const bbUpperSeries = createOverlayLine('rgba(148, 163, 184, 0.55)', 1, LineStyle.Dashed);
    const bbMiddleSeries = createOverlayLine('rgba(148, 163, 184, 0.35)', 1, LineStyle.Dotted);
    const bbLowerSeries = createOverlayLine('rgba(148, 163, 184, 0.55)', 1, LineStyle.Dashed);
    const vwapSeries = createOverlayLine('#eab308', 2, LineStyle.LargeDashed);
    const ichTenkan = createOverlayLine('#38bdf8', 1);
    const ichKijun = createOverlayLine('#fb7185', 1);
    // Ichimoku bulutu: iki alan serisi (dolgulu bulut görünümü)
    const ichSpanA = chart.addAreaSeries({
      lineColor: 'rgba(38, 166, 154, 0.75)',
      topColor: 'rgba(38, 166, 154, 0.20)',
      bottomColor: 'rgba(38, 166, 154, 0.04)',
      lineWidth: 1,
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
    });
    const ichSpanB = chart.addAreaSeries({
      lineColor: 'rgba(239, 83, 80, 0.75)',
      topColor: 'rgba(239, 83, 80, 0.20)',
      bottomColor: 'rgba(239, 83, 80, 0.04)',
      lineWidth: 1,
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
    });
    const linregCenter = createOverlayLine('#60a5fa', 2);
    const linregUpper = createOverlayLine('rgba(148, 163, 184, 0.7)', 1, LineStyle.Dashed);
    const linregLower = createOverlayLine('rgba(148, 163, 184, 0.7)', 1, LineStyle.Dashed);
    const psarSeries = createOverlayLine('#f472b6', 1, LineStyle.Dotted);
    const elliottSeries = createOverlayLine('#facc15', 1, LineStyle.Dashed);
    const stUpSeries = createOverlayLine('#16a34a', 2);
    const stDownSeries = createOverlayLine('#dc2626', 2);

    mainChartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    ema20SeriesRef.current = ema20Series;
    ema50SeriesRef.current = ema50Series;
    ema200SeriesRef.current = ema200Series;
    bbUpperSeriesRef.current = bbUpperSeries;
    bbMiddleSeriesRef.current = bbMiddleSeries;
    bbLowerSeriesRef.current = bbLowerSeries;
    vwapSeriesRef.current = vwapSeries;
    ichTenkanRef.current = ichTenkan;
    ichKijunRef.current = ichKijun;
    ichSpanARef.current = ichSpanA;
    ichSpanBRef.current = ichSpanB;
    psarRef.current = psarSeries;
    elliottRef.current = elliottSeries;
    stUpRef.current = stUpSeries;
    stDownRef.current = stDownSeries;
    linregCRef.current = linregCenter;
    linregURef.current = linregUpper;
    linregLRef.current = linregLower;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
        }
      }
    });
    ro.observe(mainContainerRef.current);

    return () => {
      ro.disconnect();
      priceLinesRef.current = [];
      fibLinesRef.current = [];
      srLinesRef.current = [];
      chart.remove();
      mainChartRef.current = null;
    };
  }, []);

  // Logaritmik / doğrusal ölçek
  useEffect(() => {
    const main = mainChartRef.current;
    const osc = oscChartRef.current;
    const mode = logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal;
    if (main) main.priceScale('right').applyOptions({ mode });
    if (osc) osc.priceScale('right').applyOptions({ mode: PriceScaleMode.Normal });
  }, [logScale]);

  // Hover OHLC güncelleme
  useEffect(() => {
    const chart = mainChartRef.current;
    const candleSeries = candleSeriesRef.current;
    if (!chart || !candleSeries) return;

    const map = new Map<number, Candle>();
    for (const c of candles) map.set(c.time, c);

    const handler = (param: { time?: unknown }) => {
      if (!param.time || typeof param.time !== 'number') {
        setHovered(null);
        return;
      }
      setHovered(map.get(param.time) ?? null);
    };

    chart.subscribeCrosshairMove(handler);
    return () => {
      chart.unsubscribeCrosshairMove(handler);
    };
  }, [candles]);

  // Veri ve overlay güncellemeleri
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    const chart = mainChartRef.current;
    if (!candleSeries || !volumeSeries || !chart || !candles.length) return;

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(38, 166, 154, 0.35)' : 'rgba(239, 83, 80, 0.35)',
      }))
    );

    const ind = analysis.indicators;
    const line = (arr: { time: number; value: number }[]) =>
      arr.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }));

    ema20SeriesRef.current?.setData(showEMA20 ? line(ind.ema20) : []);
    ema50SeriesRef.current?.setData(showEMA50 ? line(ind.ema50) : []);
    ema200SeriesRef.current?.setData(showEMA200 ? line(ind.ema200) : []);
    bbUpperSeriesRef.current?.setData(showBB ? line(ind.bbUpper) : []);
    bbMiddleSeriesRef.current?.setData(showBB ? line(ind.bbMiddle) : []);
    bbLowerSeriesRef.current?.setData(showBB ? line(ind.bbLower) : []);
    vwapSeriesRef.current?.setData(showVWAP ? line(ind.vwap || []) : []);
    ichTenkanRef.current?.setData(showIchimoku ? line(ind.ichimokuTenkan || []) : []);
    ichKijunRef.current?.setData(showIchimoku ? line(ind.ichimokuKijun || []) : []);
    ichSpanARef.current?.setData(showIchimoku ? line(ind.ichimokuSpanA || []) : []);
    ichSpanBRef.current?.setData(showIchimoku ? line(ind.ichimokuSpanB || []) : []);
    psarRef.current?.setData(showPSAR ? line(ind.psar || []) : []);
    elliottRef.current?.setData(showElliott ? line(ind.elliottLine || []) : []);
    stUpRef.current?.setData(showSuperTrend ? line(ind.supertrendUp || []) : []);
    stDownRef.current?.setData(showSuperTrend ? line(ind.supertrendDown || []) : []);
    // Regresyon kanalı: yükselişte yeşil, düşüşte kırmızı kanal
    const lrUp = analysis.linreg?.trend !== 'down';
    const lrCenterColor = lrUp ? '#22c55e' : '#ef5350';
    const lrEdgeColor = lrUp ? 'rgba(34, 197, 94, 0.75)' : 'rgba(239, 83, 80, 0.75)';
    linregCRef.current?.applyOptions({ color: lrCenterColor });
    linregURef.current?.applyOptions({ color: lrEdgeColor });
    linregLRef.current?.applyOptions({ color: lrEdgeColor });
    linregCRef.current?.setData(showLinReg ? line(ind.linregCenter || []) : []);
    linregURef.current?.setData(showLinReg ? line(ind.linregUpper || []) : []);
    linregLRef.current?.setData(showLinReg ? line(ind.linregLower || []) : []);

    // AI Sinyal okları + Engulf Bull/Bear + Elliott dalga etiketleri
    const allMarkers = [
      ...(showMarkers ? analysis.markers : []),
      ...(showEngulf ? analysis.engulfMarkers || [] : []),
      ...(showElliott ? analysis.elliottMarkers || [] : []),
      ...(showDivergence ? (analysis.divergenceV4?.labels || []) : []),
    ].sort((a, b) => a.time - b.time);
    candleSeries.setMarkers(
      allMarkers.map((m) => ({
        time: m.time as UTCTimestamp,
        position: m.position,
        color: m.color,
        shape: m.shape,
        text: m.text,
      }))
    );

    // Önceki fiyat çizgilerini temizle
    for (const pl of priceLinesRef.current) {
      try {
        candleSeries.removePriceLine(pl);
      } catch {
        // ignore
      }
    }
    priceLinesRef.current = [];

    if (showPlanLines && analysis.plan) {
      const { entry, stopLoss, tp1, tp2 } = analysis.plan;
      const lines = [
        { price: entry, color: '#2962ff', title: 'GİRİŞ', style: LineStyle.Solid, width: 1 },
        { price: stopLoss, color: '#ef5350', title: 'STOP LOSS', style: LineStyle.Dashed, width: 1 },
        { price: tp1, color: '#26a69a', title: 'TP1', style: LineStyle.Dashed, width: 1 },
        { price: tp2, color: '#10b981', title: 'TP2', style: LineStyle.Dotted, width: 2 },
      ];
      for (const l of lines) {
        if (Number.isFinite(l.price)) {
          priceLinesRef.current.push(
            candleSeries.createPriceLine({
              price: l.price,
              color: l.color,
              lineWidth: l.width as 1 | 2,
              lineStyle: l.style,
              axisLabelVisible: false,
              title: '',
            })
          );
        }
      }
    }

    // Önceki Fibonacci çizgilerini temizle
    for (const pl of fibLinesRef.current) {
      try {
        candleSeries.removePriceLine(pl);
      } catch {
        // ignore
      }
    }
    fibLinesRef.current = [];
    if (showFib && analysis.fibonacci) {
      const fibColors: Record<string, string> = {
        '0': '#94a3b8',
        '0.236': '#60a5fa',
        '0.382': '#34d399',
        '0.5': '#fbbf24',
        '0.618': '#f472b6',
        '0.786': '#c084fc',
        '1': '#94a3b8',
      };
      for (const lv of analysis.fibonacci.levels) {
        if (!Number.isFinite(lv.price)) continue;
        const ratioKey = String(lv.ratio);
        fibLinesRef.current.push(
          candleSeries.createPriceLine({
            price: lv.price,
            color: fibColors[ratioKey] || '#94a3b8',
            lineWidth: lv.ratio === 0.618 || lv.ratio === 0.5 ? 2 : 1,
            lineStyle: lv.ratio === 0 || lv.ratio === 1 ? LineStyle.Solid : LineStyle.Dashed,
            axisLabelVisible: false,
            title: '',
          })
        );
      }
    }

    // Destek / Direnç seviyeleri
    for (const pl of srLinesRef.current) {
      try {
        candleSeries.removePriceLine(pl);
      } catch {
        // ignore
      }
    }
    srLinesRef.current = [];
    if (showSR) {
      analysis.resistances.slice(0, 3).forEach((r, i) => {
        if (!Number.isFinite(r.price)) return;
        srLinesRef.current.push(
          candleSeries.createPriceLine({
            price: r.price,
            color: '#ef5350',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: false,
            title: '',
          })
        );
      });
      analysis.supports.slice(0, 3).forEach((s, i) => {
        if (!Number.isFinite(s.price)) return;
        srLinesRef.current.push(
          candleSeries.createPriceLine({
            price: s.price,
            color: '#26a69a',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: false,
            title: '',
          })
        );
      });
    }

    // Tıklanan sembolde grafiği ortala (tüm veriyi sığdır, sağa yasla)
    chart.timeScale().fitContent();
  }, [
    candles,
    analysis,
    showEMA20,
    showEMA50,
    showEMA200,
    showBB,
    showVWAP,
    showIchimoku,
    showPSAR,
    showPlanLines,
    showMarkers,
    showEngulf,
    showElliott,
    showFib,
    showSR,
    showSuperTrend,
    showLinReg,
    showDivergence,
  ]);

  // Alt Osilatör Grafiği (RSI, MACD veya Stoch RSI)
  useEffect(() => {
    if (!oscContainerRef.current) return;

    const oscChart = createChart(oscContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#131722' },
        textColor: '#9ca3af',
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: 'rgba(42, 46, 57, 0.45)' },
        horzLines: { color: 'rgba(42, 46, 57, 0.45)' },
      },
      rightPriceScale: {
        borderColor: '#2a2e39',
        scaleMargins: { top: 0.14, bottom: 0.12 },
      },
      timeScale: {
        borderColor: '#2a2e39',
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#4b5563', width: 1, style: LineStyle.Dashed },
        horzLine: { color: '#4b5563', width: 1, style: LineStyle.Dashed },
      },
    });

    const ind = analysis.indicators;
    const lineData = (arr: { time: number; value: number }[]) =>
      arr.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }));

    const addGuide = (series: ISeriesApi<'Line'>, price: number, color: string, title?: string) =>
      series.createPriceLine({
        price,
        color,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title,
      });

    if (oscillator === 'rsi') {
      const rsiSeries = oscChart.addLineSeries({
        color: '#a78bfa',
        lineWidth: 2,
        priceLineVisible: false,
      });
      rsiSeries.setData(lineData(ind.rsi));
      addGuide(rsiSeries, 70, 'rgba(239, 83, 80, 0.6)', '70');
      addGuide(rsiSeries, 30, 'rgba(38, 166, 154, 0.6)', '30');
    } else if (oscillator === 'macd') {
      const hist = oscChart.addHistogramSeries({
        priceLineVisible: false,
      });
      hist.setData(
        ind.macdHist.map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
          color: p.color,
        }))
      );
      const macdLine = oscChart.addLineSeries({
        color: '#3b82f6',
        lineWidth: 2,
        lastValueVisible: false,
        priceLineVisible: false,
      });
      macdLine.setData(lineData(ind.macdLine));
      const sigLine = oscChart.addLineSeries({
        color: '#f59e0b',
        lineWidth: 1,
        lastValueVisible: false,
        priceLineVisible: false,
      });
      sigLine.setData(lineData(ind.macdSignal));
    } else if (oscillator === 'stochrsi') {
      const kSeries = oscChart.addLineSeries({
        color: '#38bdf8',
        lineWidth: 2,
        priceLineVisible: false,
      });
      kSeries.setData(lineData(ind.stochRsiK || []));
      const dSeries = oscChart.addLineSeries({
        color: '#fb7185',
        lineWidth: 1,
        priceLineVisible: false,
      });
      dSeries.setData(lineData(ind.stochRsiD || []));
      addGuide(kSeries, 80, 'rgba(239, 83, 80, 0.6)', '80');
      addGuide(kSeries, 20, 'rgba(38, 166, 154, 0.6)', '20');
    } else if (oscillator === 'stoch') {
      const kSeries = oscChart.addLineSeries({
        color: '#38bdf8',
        lineWidth: 2,
        priceLineVisible: false,
      });
      kSeries.setData(lineData(ind.stochK || []));
      const dSeries = oscChart.addLineSeries({
        color: '#f59e0b',
        lineWidth: 1,
        priceLineVisible: false,
      });
      dSeries.setData(lineData(ind.stochD || []));
      addGuide(kSeries, 80, 'rgba(239, 83, 80, 0.6)', '80');
      addGuide(kSeries, 20, 'rgba(38, 166, 154, 0.6)', '20');
    } else if (oscillator === 'cmf') {
      const cmfSeries = oscChart.addLineSeries({
        color: '#22d3ee',
        lineWidth: 2,
        priceLineVisible: false,
      });
      cmfSeries.setData(lineData(ind.cmf || []));
      addGuide(cmfSeries, 0, 'rgba(148, 163, 184, 0.7)', '0');
      addGuide(cmfSeries, 0.05, 'rgba(38, 166, 154, 0.6)', '+0.05');
      addGuide(cmfSeries, -0.05, 'rgba(239, 83, 80, 0.6)', '-0.05');
    } else if (oscillator === 'obv') {
      // OBV (On-Balance Volume)
      const obvSeries = oscChart.addLineSeries({
        color: '#c084fc',
        lineWidth: 2,
        priceLineVisible: false,
        priceFormat: { type: 'volume' },
      });
      obvSeries.setData(lineData(ind.obv || []));
    } else if (oscillator === 'netvol') {
      // Net Hacim: yükselen mumlar pozitif, düşen mumlar negatif
      const netVolSeries = oscChart.addHistogramSeries({
        priceLineVisible: false,
        priceFormat: { type: 'volume' },
      });
      netVolSeries.setData(
        (ind.netVolume || []).map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
          color: p.color,
        }))
      );
    } else if (oscillator === 'atr') {
      const atrSeries = oscChart.addLineSeries({
        color: '#f59e0b',
        lineWidth: 2,
        priceLineVisible: false,
      });
      atrSeries.setData(lineData(ind.atr || []));
    } else if (oscillator === 'zscore') {
      const zSeries = oscChart.addLineSeries({
        color: '#22d3ee',
        lineWidth: 2,
        priceLineVisible: false,
      });
      zSeries.setData(lineData(ind.zscore || []));
      addGuide(zSeries, 0, 'rgba(148, 163, 184, 0.7)', '0');
      addGuide(zSeries, 2, 'rgba(239, 83, 80, 0.6)', '+2');
      addGuide(zSeries, -2, 'rgba(38, 166, 154, 0.6)', '-2');
    } else if (oscillator === 'adx') {
      const adxSeries = oscChart.addLineSeries({
        color: '#f472b6',
        lineWidth: 2,
        priceLineVisible: false,
      });
      adxSeries.setData(lineData(ind.adx || []));
      addGuide(adxSeries, 25, 'rgba(148, 163, 184, 0.7)', '25');
      addGuide(adxSeries, 20, 'rgba(148, 163, 184, 0.4)', '20');
    } else if (oscillator === 'ao') {
      // Awesome Oscillator (histogram)
      const aoSeries = oscChart.addHistogramSeries({ priceLineVisible: false });
      aoSeries.setData(
        (ind.awesomeOscillator || []).map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
          color: p.color,
        }))
      );
      const aoGuide = oscChart.addLineSeries({ color: 'transparent', lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      aoGuide.setData(lineData(ind.awesomeOscillator || []));
      addGuide(aoGuide, 0, 'rgba(148, 163, 184, 0.7)', '0');
    } else {
      // Vortex (VI+ / VI-)
      const viPlus = oscChart.addLineSeries({
        color: '#26a69a',
        lineWidth: 2,
        priceLineVisible: false,
      });
      viPlus.setData(lineData(ind.vortexPlus || []));
      const viMinus = oscChart.addLineSeries({
        color: '#ef5350',
        lineWidth: 2,
        priceLineVisible: false,
      });
      viMinus.setData(lineData(ind.vortexMinus || []));
      addGuide(viPlus, 1, 'rgba(148, 163, 184, 0.7)', '1');
    }

    oscChart.timeScale().fitContent();
    oscChartRef.current = oscChart;
    if (logScale) {
      // logScale yalnızca ana fiyat grafiğine uygulanır; osilatör her zaman doğrusal
    }

    // Ana grafikle zaman ekseni senkronizasyonu
    const mainChart = mainChartRef.current;
    let syncing = false;
    const onMainRange = (range: { from: number; to: number } | null) => {
      if (!range || syncing) return;
      syncing = true;
      try {
        oscChart.timeScale().setVisibleLogicalRange(range);
      } catch {
        // ignore
      }
      syncing = false;
    };
    if (mainChart) {
      mainChart.timeScale().subscribeVisibleLogicalRangeChange(onMainRange);
    }

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          oscChart.applyOptions({ width, height });
        }
      }
    });
    ro.observe(oscContainerRef.current);

    return () => {
      if (mainChart) {
        mainChart.timeScale().unsubscribeVisibleLogicalRangeChange(onMainRange);
      }
      ro.disconnect();
      oscChart.remove();
      oscChartRef.current = null;
    };
  }, [analysis.indicators, oscillator]);

  const active = hovered ?? lastCandle;
  const isUp = active ? active.close >= active.open : true;
  const ind = analysis.indicators;

  // Sol tarafta gösterilecek seviye etiketleri (sağ fiyat eksenini kapatmasın)
  const levels = useMemo(() => {
    const list: { key: string; price: number; text: string; color: string }[] = [];
    const lastVal = (arr?: { value: number }[]) => {
      const v = arr && arr.length ? arr[arr.length - 1]?.value : null;
      return typeof v === 'number' && Number.isFinite(v) ? v : null;
    };
    const indLast = analysis.indicators;
    if (showEMA20) {
      const v = lastVal(indLast.ema20);
      if (v !== null) list.push({ key: 'ema20', price: v, text: `EMA20 ${v.toFixed(2)}`, color: '#f59e0b' });
    }
    if (showEMA50) {
      const v = lastVal(indLast.ema50);
      if (v !== null) list.push({ key: 'ema50', price: v, text: `EMA50 ${v.toFixed(2)}`, color: '#3b82f6' });
    }
    if (showEMA200) {
      const v = lastVal(indLast.ema200);
      if (v !== null) list.push({ key: 'ema200', price: v, text: `EMA200 ${v.toFixed(2)}`, color: '#a855f7' });
    }
    if (showVWAP) {
      const v = lastVal(indLast.vwap) ?? analysis.vwap;
      if (v !== null && Number.isFinite(v)) list.push({ key: 'vwap', price: v, text: `VWAP ${v.toFixed(2)}`, color: '#eab308' });
    }
    if (showBB) {
      const up = lastVal(indLast.bbUpper);
      const lo = lastVal(indLast.bbLower);
      if (up !== null) list.push({ key: 'bb-upper', price: up, text: `BB Üst ${up.toFixed(2)}`, color: '#94a3b8' });
      if (lo !== null) list.push({ key: 'bb-lower', price: lo, text: `BB Alt ${lo.toFixed(2)}`, color: '#94a3b8' });
    }
    if (showPSAR) {
      const v = lastVal(indLast.psar) ?? analysis.psar;
      if (v !== null && Number.isFinite(v)) list.push({ key: 'psar', price: v, text: `PSAR ${v.toFixed(2)}`, color: '#f472b6' });
    }
    if (showIchimoku) {
      const items: { key: string; v: number | null | undefined; label: string; color: string }[] = [
        { key: 'tenkan', v: lastVal(indLast.ichimokuTenkan) ?? analysis.ichimoku.tenkan, label: 'Tenkan', color: '#38bdf8' },
        { key: 'kijun', v: lastVal(indLast.ichimokuKijun) ?? analysis.ichimoku.kijun, label: 'Kijun', color: '#fb7185' },
        { key: 'spanA', v: lastVal(indLast.ichimokuSpanA) ?? analysis.ichimoku.spanA, label: 'Span A', color: '#26a69a' },
        { key: 'spanB', v: lastVal(indLast.ichimokuSpanB) ?? analysis.ichimoku.spanB, label: 'Span B', color: '#ef5350' },
      ];
      for (const it of items) {
        if (it.v !== null && it.v !== undefined && Number.isFinite(it.v)) {
          list.push({ key: `ich-${it.key}`, price: it.v, text: `${it.label} ${it.v.toFixed(2)}`, color: it.color });
        }
      }
    }
    if (showLinReg) {
      const lrColor = analysis.linreg?.trend === 'down' ? '#ef5350' : '#22c55e';
      const up = lastVal(indLast.linregUpper);
      const lo = lastVal(indLast.linregLower);
      if (up !== null) list.push({ key: 'lr-upper', price: up, text: `Kanal Üst ${up.toFixed(2)}`, color: lrColor });
      if (lo !== null) list.push({ key: 'lr-lower', price: lo, text: `Kanal Alt ${lo.toFixed(2)}`, color: lrColor });
    }
    if (showPlanLines && analysis.plan) {
      const p = analysis.plan;
      list.push({ key: 'entry', price: p.entry, text: `GİRİŞ ${p.entry.toFixed(2)}`, color: '#60a5fa' });
      list.push({ key: 'sl', price: p.stopLoss, text: `STOP ${p.stopLoss.toFixed(2)}`, color: '#ef5350' });
      list.push({ key: 'tp1', price: p.tp1, text: `TP1 ${p.tp1.toFixed(2)}`, color: '#26a69a' });
      list.push({ key: 'tp2', price: p.tp2, text: `TP2 ${p.tp2.toFixed(2)}`, color: '#10b981' });
    }
    if (showFib && analysis.fibonacci) {
      const fibColors: Record<string, string> = {
        '0': '#94a3b8',
        '0.236': '#60a5fa',
        '0.382': '#34d399',
        '0.5': '#fbbf24',
        '0.618': '#f472b6',
        '0.786': '#c084fc',
        '1': '#94a3b8',
      };
      for (const lv of analysis.fibonacci.levels) {
        const rk = String(lv.ratio);
        list.push({
          key: `fib-${rk}`,
          price: lv.price,
          text: `Fib ${rk} · ${lv.price.toFixed(2)}`,
          color: fibColors[rk] || '#94a3b8',
        });
      }
    }
    if (showSR) {
      analysis.resistances.slice(0, 3).forEach((r, i) =>
        list.push({ key: `r${i}`, price: r.price, text: `DİRENÇ R${i + 1} · ${r.price.toFixed(2)}`, color: '#ef5350' })
      );
      analysis.supports.slice(0, 3).forEach((s, i) =>
        list.push({ key: `s${i}`, price: s.price, text: `DESTEK S${i + 1} · ${s.price.toFixed(2)}`, color: '#26a69a' })
      );
    }
    if (showSuperTrend && analysis.superTrend !== null && analysis.superTrend !== undefined) {
      list.push({
        key: 'supertrend',
        price: analysis.superTrend,
        text: `SuperTrend · ${analysis.superTrend.toFixed(2)}`,
        color: analysis.superTrendDir === 'up' ? '#16a34a' : '#dc2626',
      });
    }
    return list;
  }, [
    analysis,
    showEMA20,
    showEMA50,
    showEMA200,
    showVWAP,
    showBB,
    showPSAR,
    showIchimoku,
    showLinReg,
    showPlanLines,
    showFib,
    showSR,
    showSuperTrend,
  ]);

  const [levelLabels, setLevelLabels] = useState<{ key: string; text: string; color: string; top: number }[]>([]);
  const levelsKey = levels.map((l) => `${l.key}:${l.price}`).join('|');
  useEffect(() => {
    const compute = () => {
      const series = candleSeriesRef.current;
      const container = mainContainerRef.current;
      if (!series || !container) return;
      const height = container.clientHeight;
      const placed: { key: string; text: string; color: string; top: number }[] = [];
      for (const l of levels) {
        if (!Number.isFinite(l.price)) continue;
        const y = series.priceToCoordinate(l.price);
        if (y === null || y === undefined) continue;
        if (y < 4 || y > height - 4) continue;
        placed.push({ key: l.key, text: l.text, color: l.color, top: y });
      }
      placed.sort((a, b) => a.top - b.top);
      // Üst üste binmeyi önle (en az 16px aralık)
      for (let i = 1; i < placed.length; i++) {
        if (placed[i].top - placed[i - 1].top < 16) placed[i].top = placed[i - 1].top + 16;
      }
      // Şeridin dışına taşanları gösterme
      for (let i = 0; i < placed.length; i++) {
        if (placed[i].top > height - 6) {
          placed.splice(i);
          break;
        }
      }
      setLevelLabels((prev) => {
        if (
          prev.length === placed.length &&
          prev.every((p, i) => p.key === placed[i].key && Math.abs(p.top - placed[i].top) < 0.5)
        ) {
          return prev;
        }
        return placed;
      });
    };
    compute();
    const timer = window.setInterval(compute, 120);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelsKey]);
  // Divergence V4 çizgileri: zaman/fiyat -> ekran koordinatı (SVG üst katman)
  const [divLines, setDivLines] = useState<
    { x1: number; y1: number; x2: number; y2: number; color: string; dashed: boolean }[]
  >([]);
  useEffect(() => {
    const compute = () => {
      const chart = mainChartRef.current;
      const series = candleSeriesRef.current;
      const data = showDivergence ? analysis.divergenceV4?.lines || [] : [];
      if (!chart || !series || data.length === 0) {
        setDivLines((prev) => (prev.length === 0 ? prev : []));
        return;
      }
      const ts = chart.timeScale();
      const next: { x1: number; y1: number; x2: number; y2: number; color: string; dashed: boolean }[] = [];
      for (const l of data) {
        const x1 = ts.timeToCoordinate(l.time1 as UTCTimestamp);
        const x2 = ts.timeToCoordinate(l.time2 as UTCTimestamp);
        const y1 = series.priceToCoordinate(l.price1);
        const y2 = series.priceToCoordinate(l.price2);
        if (x1 === null || x2 === null || y1 === null || y2 === null) continue;
        next.push({ x1, y1, x2, y2, color: l.color, dashed: l.dashed });
      }
      setDivLines((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    compute();
    const timer = window.setInterval(compute, 150);
    return () => window.clearInterval(timer);
  }, [analysis.divergenceV4, showDivergence, candles]);

  const fmt = (v: number | null | undefined, d = 2) =>
    v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d);

  return (
    <div className="flex flex-col h-full w-full bg-[#131722] border border-[#2a2e39] rounded-lg overflow-hidden">
      {/* Ana grafik */}
      <div className="relative flex-1 min-h-[340px]">
        {/* OHLC Legend + Gösterge Kutusu (TradingView tarzı) */}
        <div className="pointer-events-none absolute top-2.5 left-3 z-10 flex flex-col gap-1 max-w-[calc(100%-150px)] sm:max-w-[calc(100%-90px)]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono bg-[#131722]/80 backdrop-blur-xs px-2.5 py-1 rounded border border-[#2a2e39]/60">
            <span className="font-sans font-semibold text-white text-xs whitespace-nowrap">
              {symbol}
              <span className="text-slate-300 font-medium"> · {name}</span>
              <span className="text-slate-400"> · {interval.toUpperCase()}</span>
            </span>
            {active && (
              <>
                <span className="text-slate-400">
                  A <span className={isUp ? 'text-[#26a69a]' : 'text-[#ef5350]'}>{active.open.toFixed(2)}</span>
                </span>
                <span className="text-slate-400">
                  Y <span className={isUp ? 'text-[#26a69a]' : 'text-[#ef5350]'}>{active.high.toFixed(2)}</span>
                </span>
                <span className="text-slate-400">
                  D <span className={isUp ? 'text-[#26a69a]' : 'text-[#ef5350]'}>{active.low.toFixed(2)}</span>
                </span>
                <span className="text-slate-400">
                  K <span className={isUp ? 'text-[#26a69a]' : 'text-[#ef5350]'}>{active.close.toFixed(2)}</span>
                </span>
                <span className="text-slate-400">
                  H <span className="text-slate-200">{(active.volume / 1_000_000).toFixed(2)}M</span>
                </span>
              </>
            )}
          </div>

          {/* Açık göstergelerin değer kutusu — TradingView gibi tıkla aç/kapat */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono bg-[#131722]/80 backdrop-blur-xs px-2.5 py-1 rounded border border-[#2a2e39]/60 w-fit">
            <button
              onClick={() => onToggleIndicator('ema20')}
              title="EMA20 göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showEMA20 ? 'text-amber-400' : 'text-slate-500 line-through'}`}
            >
              EMA20 <span className={showEMA20 ? 'text-amber-200/90' : ''}>{showEMA20 ? fmt(analysis.indicators.ema20.at(-1)?.value) : ''}</span>
            </button>
            <button
              onClick={() => onToggleIndicator('ema50')}
              title="EMA50 göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showEMA50 ? 'text-blue-400' : 'text-slate-500 line-through'}`}
            >
              EMA50 <span className={showEMA50 ? 'text-blue-200/90' : ''}>{showEMA50 ? fmt(analysis.indicators.ema50.at(-1)?.value) : ''}</span>
            </button>
            <button
              onClick={() => onToggleIndicator('ema200')}
              title="EMA200 göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showEMA200 ? 'text-purple-400' : 'text-slate-500 line-through'}`}
            >
              EMA200 <span className={showEMA200 ? 'text-purple-200/90' : ''}>{showEMA200 ? fmt(analysis.indicators.ema200.at(-1)?.value) : ''}</span>
            </button>
            <button
              onClick={() => onToggleIndicator('vwap')}
              title="VWAP göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showVWAP ? 'text-yellow-400' : 'text-slate-500 line-through'}`}
            >
              VWAP <span className={showVWAP ? 'text-yellow-200/90' : ''}>{showVWAP ? fmt(analysis.vwap) : ''}</span>
            </button>
            <button
              onClick={() => onToggleIndicator('bb')}
              title="Bollinger Bantları göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showBB ? 'text-slate-300' : 'text-slate-500 line-through'}`}
            >
              BB(20,2) <span className={showBB ? 'text-slate-400' : ''}>{showBB ? `${fmt(analysis.indicators.bbLower.at(-1)?.value)} / ${fmt(analysis.indicators.bbUpper.at(-1)?.value)}` : ''}</span>
            </button>
            <button
              onClick={() => onToggleIndicator('psar')}
              title="Parabolic SAR göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showPSAR ? 'text-pink-400' : 'text-slate-500 line-through'}`}
            >
              PSAR <span className={showPSAR ? 'text-pink-200/90' : ''}>{showPSAR ? fmt(analysis.psar) : ''}</span>
            </button>
            <button
              onClick={() => onToggleIndicator('linreg')}
              title="Lineer Regresyon Kanalı göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showLinReg ? (analysis.linreg?.trend === 'down' ? 'text-red-400' : 'text-green-400') : 'text-slate-500 line-through'}`}
            >
              Regresyon Kanalı {showLinReg && analysis.linreg && (`${analysis.linreg.trend === 'down' ? '↓' : '↑'}%${Math.abs(analysis.linreg.changePct ?? 0).toFixed(1)}`)}
            </button>
            <button
              onClick={() => onToggleIndicator('divergence')}
              title="Divergence V4 göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showDivergence ? 'text-yellow-300' : 'text-slate-500 line-through'}`}
            >
              Divergence V4
            </button>
            <button
              onClick={() => onToggleIndicator('supertrend')}
              title="SuperTrend göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showSuperTrend ? 'text-green-400' : 'text-slate-500 line-through'}`}
            >
              SuperTrend {showSuperTrend && <span className={analysis.superTrendDir === 'up' ? 'text-green-300' : 'text-red-400'}>{fmt(analysis.superTrend)}</span>}
            </button>
            <button
              onClick={() => onToggleIndicator('fib')}
              title="Auto Fibonacci göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showFib ? 'text-yellow-300' : 'text-slate-500 line-through'}`}
            >
              Auto Fib
            </button>
            <button
              onClick={() => onToggleIndicator('sr')}
              title="Destek / Direnç seviyeleri göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showSR ? 'text-emerald-300' : 'text-slate-500 line-through'}`}
            >
              Destek/Direnç
            </button>
            <button
              onClick={() => onToggleIndicator('elliott')
              }
              title="Elliott Wave göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showElliott ? 'text-yellow-400' : 'text-slate-500 line-through'}`}
            >
              Elliott Dalga
            </button>
            <button
              onClick={() => onToggleIndicator('ichimoku')}
              title="Ichimoku göster/gizle"
              className={`px-1 rounded transition cursor-pointer hover:bg-[#1e222d] ${showIchimoku ? 'text-sky-300' : 'text-slate-500 line-through'}`}
            >
              Ichimoku{' '}
              {showIchimoku && (
                <span className="text-sky-200/90">
                  T {fmt(analysis.ichimoku.tenkan)} · K <span className="text-rose-300">{fmt(analysis.ichimoku.kijun)}</span> · Bulut{' '}
                  {fmt(Math.min(analysis.ichimoku.spanA ?? Infinity, analysis.ichimoku.spanB ?? Infinity))} -{' '}
                  {fmt(Math.max(analysis.ichimoku.spanA ?? -Infinity, analysis.ichimoku.spanB ?? -Infinity))}
                </span>
              )}
            </button>
            <span className="text-slate-400 px-1">
              ADX <span className="text-slate-200">{fmt(analysis.adx?.value, 1)}</span>
            </span>
            {showEngulf && (
              <span className="text-slate-300">
                Engulf Bull/Bear{' '}
                <span className="text-[#26a69a]">▲</span>
                <span className="text-[#ef5350]">▼</span>
              </span>
            )}
          </div>
        </div>

        {/* Logaritmik / Doğrusal ölçek düğmesi */}
        <button
          onClick={() => setLogScale((v) => !v)}
          title="Logaritmik fiyat ölçeği (TradingView tarzı)"
          className={`absolute top-2.5 right-2.5 z-20 flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold border transition cursor-pointer ${
            logScale
              ? 'bg-[#2962ff]/25 text-[#93c5fd] border-[#2962ff]/60'
              : 'bg-[#131722]/85 text-slate-400 border-[#2a2e39] hover:text-slate-200'
          }`}
        >
          <Sigma className="w-3 h-3" />
          LOG
        </button>

        {/* Seviye etiketleri — doğrudan grafiğin üstünde, sol kenarda, ince görünüm */}
        <div className="pointer-events-none absolute inset-0 z-10">
          {levelLabels.map((l) => (
            <div
              key={l.key}
              style={{ top: l.top, borderColor: l.color, color: l.color }}
              className="absolute left-1 -translate-y-1/2 text-[9px] font-mono font-semibold px-1 py-0 rounded bg-[#131722]/65 border whitespace-nowrap"
            >
              {l.text}
            </div>
          ))}
        </div>
        {showDivergence && divLines.length > 0 && (
          <svg className="pointer-events-none absolute inset-0 z-[6] w-full h-full overflow-hidden">
            {divLines.map((l, i) => (
              <line
                key={i}
                x1={l.x1}
                y1={l.y1}
                x2={l.x2}
                y2={l.y2}
                stroke={l.color}
                strokeWidth={l.dashed ? 1 : 2}
                strokeDasharray={l.dashed ? '4 3' : undefined}
                strokeLinecap="round"
                opacity={0.9}
              />
            ))}
          </svg>
        )}
        <div ref={mainContainerRef} className="w-full h-full" />
      </div>

      {/* Alt Osilatör Şeridi */}
      <div className="border-t border-[#2a2e39] h-[145px] shrink-0 flex flex-col">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between px-3 py-1 bg-[#0f131d] border-b border-[#2a2e39]/70 text-[11px] gap-0.5">
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { k: 'rsi', l: 'RSI (14)' },
                { k: 'macd', l: 'MACD' },
                { k: 'stochrsi', l: 'Stoch RSI' },
                { k: 'stoch', l: 'Stochastic' },
                { k: 'cmf', l: 'CMF (Para Akışı)' },
                { k: 'obv', l: 'OBV' },
                { k: 'netvol', l: 'Net Hacim' },
                { k: 'atr', l: 'ATR' },
                { k: 'zscore', l: 'Z-Score' },
                { k: 'vortex', l: 'Vortex' },
                { k: 'adx', l: 'ADX' },
                { k: 'ao', l: 'Awesome' },
              ] as const
            ).map((o) => (
              <button
                key={o.k}
                onClick={() => onOscillatorChange(o.k)}
                className={`shrink-0 px-2 py-0.5 rounded font-medium transition cursor-pointer ${
                  oscillator === o.k
                    ? 'bg-[#2962ff]/20 text-[#60a5fa] border border-[#2962ff]/50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {o.l}
              </button>
            ))}
          </div>
          <div className="font-mono text-[10.5px] text-slate-300 tabular-nums whitespace-nowrap pl-0 sm:pl-2 overflow-x-auto">
            {oscillator === 'rsi' ? (
              <span>
                RSI:{' '}
                <span
                  className={
                    analysis.rsi > 70
                      ? 'text-[#ef5350]'
                      : analysis.rsi < 30
                        ? 'text-[#26a69a]'
                        : 'text-purple-300'
                  }
                >
                  {analysis.rsi.toFixed(1)}
                </span>
              </span>
            ) : oscillator === 'macd' ? (
              <span>
                MACD: <span className="text-blue-400">{analysis.macd.line.toFixed(3)}</span> · Sig:{' '}
                <span className="text-amber-400">{analysis.macd.signal.toFixed(3)}</span> · Hist:{' '}
                <span className={analysis.macd.histogram >= 0 ? 'text-[#26a69a]' : 'text-[#ef5350]'}>
                  {analysis.macd.histogram.toFixed(3)}
                </span>
              </span>
            ) : oscillator === 'stochrsi' ? (
              <span>
                %K: <span className="text-sky-400">{fmt(analysis.stochRsi?.k, 1)}</span> · %D:{' '}
                <span className="text-rose-400">{fmt(analysis.stochRsi?.d, 1)}</span>
              </span>
            ) : oscillator === 'stoch' ? (
              <span>
                %K: <span className="text-sky-400">{fmt(ind.stochK?.at(-1)?.value, 1)}</span> · %D:{' '}
                <span className="text-amber-400">{fmt(ind.stochD?.at(-1)?.value, 1)}</span>
              </span>
            ) : oscillator === 'cmf' ? (
              <span>
                CMF: <span className={(analysis.cmf ?? 0) >= 0 ? 'text-[#26a69a]' : 'text-[#ef5350]'}>{fmt(analysis.cmf, 3)}</span>{' '}
                <span className="text-slate-500">({(analysis.cmf ?? 0) >= 0.05 ? 'Para girişi' : (analysis.cmf ?? 0) <= -0.05 ? 'Para çıkışı' : 'Denge'})</span>
              </span>
            ) : oscillator === 'obv' ? (
              <span>
                OBV: <span className="text-purple-300">{fmt(analysis.obv, 0)}</span>
              </span>
            ) : oscillator === 'atr' ? (
              <span>
                ATR: <span className="text-amber-400">{fmt(analysis.atr)}</span> <span className="text-slate-500">(%{fmt(analysis.atrPct)})</span>
              </span>
            ) : oscillator === 'zscore' ? (
              <span>
                Z-Score: <span className={(analysis.zScore ?? 0) >= 0 ? 'text-cyan-300' : 'text-[#ef5350]'}>{fmt(analysis.zScore, 2)}</span>
              </span>
            ) : oscillator === 'adx' ? (
              <span>
                ADX: <span className="text-pink-400">{fmt(analysis.adx?.value, 1)}</span> · +DI:{' '}
                <span className="text-[#26a69a]">{fmt(analysis.adx?.plusDI, 1)}</span> · -DI:{' '}
                <span className="text-[#ef5350]">{fmt(analysis.adx?.minusDI, 1)}</span>
              </span>
            ) : oscillator === 'vortex' ? (
              <span>
                VI+: <span className="text-[#26a69a]">{fmt(analysis.vortex?.plus, 2)}</span> · VI-:{' '}
                <span className="text-[#ef5350]">{fmt(analysis.vortex?.minus, 2)}</span>
              </span>
            ) : oscillator === 'ao' ? (
              <span>
                Awesome:{' '}
                <span className={(analysis.awesomeOscillator ?? 0) >= 0 ? 'text-[#26a69a]' : 'text-[#ef5350]'}>
                  {fmt(analysis.awesomeOscillator, 3)}
                </span>
              </span>
            ) : (() => {
              const lastNet = ind.netVolume?.at(-1)?.value ?? 0;
              return (
                <span>
                  Net Hacim:{' '}
                  <span className={lastNet >= 0 ? 'text-[#26a69a]' : 'text-[#ef5350]'}>
                    {lastNet >= 0 ? '+' : ''}
                    {(lastNet / 1_000_000).toFixed(2)}M
                  </span>
                </span>
              );
            })()}
          </div>
        </div>
        <div ref={oscContainerRef} className="w-full flex-1 min-h-0" />
      </div>
    </div>
  );
}
