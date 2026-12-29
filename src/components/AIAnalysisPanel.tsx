import { useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Sparkles,
  ShieldAlert,
  Target,
  Activity,
  Calculator,
  KeyRound,
  ChevronDown,
  ChevronUp,
  Radar,
} from 'lucide-react';
import type { AnalysisData, PerformanceData } from '../types';
import { getCurrencySymbol } from '../currency';

interface AIAnalysisPanelProps {
  analysis: AnalysisData;
  symbol: string;
  interval: string;
  performance?: PerformanceData | null;
  currency?: string;
}

export default function AIAnalysisPanel({
  analysis,
  symbol,
  interval,
  performance,
  currency,
}: AIAnalysisPanelProps) {
  const cur = getCurrencySymbol(symbol, currency);
  const [accountSize, setAccountSize] = useState(10000);
  const [riskPct, setRiskPct] = useState(1.5);
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [geminiKey, setGeminiKey] = useState(() => localStorage.getItem('gemini_api_key') || '');
  const [llmLoading, setLlmLoading] = useState(false);
  const [llmText, setLlmText] = useState<string | null>(null);
  const [llmError, setLlmError] = useState<string | null>(null);

  const isLong = analysis.direction === 'LONG';
  const isShort = analysis.direction === 'SHORT';

  // Pozisyon Boyutu Hesabı
  const stopDist = Math.abs(analysis.plan.entry - analysis.plan.stopLoss);
  const riskUsd = (accountSize * riskPct) / 100;
  const shares = stopDist > 0 ? Math.floor(riskUsd / stopDist) : 0;
  const posValue = shares * analysis.plan.entry;

  const gaugeLeft = Math.max(0, Math.min(100, (analysis.score + 100) / 2));
  const tahtaci = analysis.tahtaci;
  const tahtaciMarkerLeft = tahtaci ? Math.max(0, Math.min(100, (tahtaci.score + 100) / 2)) : 50;

  const runGeminiExplain = async () => {
    setLlmLoading(true);
    setLlmError(null);
    setLlmText(null);
    try {
      if (geminiKey.trim()) {
        localStorage.setItem('gemini_api_key', geminiKey.trim());
      }
      const res = await fetch('/api/ai-explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          interval,
          analysis,
          apiKey: geminiKey.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLlmError(json.error || 'AI yorumu alınamadı.');
      } else {
        setLlmText(json.text);
      }
    } catch (err) {
      setLlmError(err instanceof Error ? err.message : 'Bağlantı hatası');
    } finally {
      setLlmLoading(false);
    }
  };

  return (
    <aside className="flex flex-col h-full bg-[#131722] border border-[#2a2e39] rounded-lg overflow-hidden">
      {/* Başlık */}
      <div className="px-3.5 py-2.5 border-b border-[#2a2e39] flex items-center justify-between bg-[#0f131d]">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#2962ff]" />
          <h2 className="text-xs font-semibold text-white uppercase tracking-wide">
            AI Pozisyon Tahmini
          </h2>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1e222d] text-slate-300 border border-[#2a2e39]">
          {analysis.regime}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Ana Karar Kartı */}
        <div
          className={`rounded-lg p-3.5 border ${
            isLong
              ? 'bg-[#26a69a]/10 border-[#26a69a]/40'
              : isShort
                ? 'bg-[#ef5350]/10 border-[#ef5350]/40'
                : 'bg-slate-700/15 border-slate-600/40'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
                Önerilen Yön ({symbol})
              </p>
              <div className="flex items-center gap-2 mt-1">
                {isLong ? (
                  <TrendingUp className="w-6 h-6 text-[#26a69a]" />
                ) : isShort ? (
                  <TrendingDown className="w-6 h-6 text-[#ef5350]" />
                ) : (
                  <Minus className="w-6 h-6 text-slate-300" />
                )}
                <span
                  className={`text-2xl font-bold tracking-tight ${
                    isLong ? 'text-[#26a69a]' : isShort ? 'text-[#ef5350]' : 'text-slate-200'
                  }`}
                >
                  {analysis.direction}
                </span>
              </div>
            </div>

            <div className="text-right">
              <p className="text-[10px] text-slate-400 uppercase tracking-wider">Güven Skoru</p>
              <p className="text-2xl font-bold font-mono text-white tabular-nums mt-0.5">
                %{analysis.confidence}
              </p>
            </div>
          </div>

          {/* Skor Barı (-100 .. +100) */}
          <div className="mt-3">
            <div className="flex justify-between text-[10px] font-mono text-slate-400 mb-1">
              <span className="text-[#ef5350]">SHORT (-100)</span>
              <span className="text-white font-semibold">
                Skor: {analysis.score > 0 ? '+' : ''}
                {analysis.score}
              </span>
              <span className="text-[#26a69a]">LONG (+100)</span>
            </div>
            <div className="relative h-2 rounded-full bg-gradient-to-r from-[#ef5350] via-[#475569] to-[#26a69a]">
              <div
                style={{ left: `${gaugeLeft}%` }}
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#0d1017] shadow"
              />
            </div>
            <div className="flex justify-between text-[10px] mt-1.5 text-slate-300">
              <span>Boğa: <strong className="text-[#26a69a]">{analysis.counts.bullish}</strong></span>
              <span>Nötr: <strong className="text-slate-300">{analysis.counts.neutral}</strong></span>
              <span>Ayı: <strong className="text-[#ef5350]">{analysis.counts.bearish}</strong></span>
            </div>
          </div>
        </div>

        {/* Giriş / SL / TP İşlem Planı */}
        <div className="rounded-lg border border-[#2a2e39] bg-[#0f131d] p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
              <Target className="w-3.5 h-3.5 text-[#2962ff]" />
              İşlem Planı (ATR Bazlı)
            </div>
            <span className="text-[10px] font-mono text-[#60a5fa] bg-[#2962ff]/15 px-1.5 py-0.5 rounded">
              R:R 1:{analysis.plan.riskReward}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
            <div className="bg-[#131722] rounded p-2 border border-[#2a2e39]/70">
              <div className="text-[10px] text-slate-400 font-sans">Giriş Fiyatı</div>
              <div className="text-white font-semibold mt-0.5">{cur}{analysis.plan.entry.toFixed(2)}</div>
            </div>
            <div className="bg-[#131722] rounded p-2 border border-[#ef5350]/35">
              <div className="text-[10px] text-[#ef5350] font-sans">Stop-Loss</div>
              <div className="text-[#ef5350] font-semibold mt-0.5">
                {cur}{analysis.plan.stopLoss.toFixed(2)}{' '}
                <span className="text-[10px] opacity-80">(-%{analysis.plan.stopPct})</span>
              </div>
            </div>
            <div className="bg-[#131722] rounded p-2 border border-[#26a69a]/35">
              <div className="text-[10px] text-[#26a69a] font-sans">Hedef 1 (TP1)</div>
              <div className="text-[#26a69a] font-semibold mt-0.5">
                {cur}{analysis.plan.tp1.toFixed(2)}{' '}
                <span className="text-[10px] opacity-80">(+%{analysis.plan.tp1Pct})</span>
              </div>
            </div>
            <div className="bg-[#131722] rounded p-2 border border-[#10b981]/35">
              <div className="text-[10px] text-[#10b981] font-sans">Hedef 2 (TP2)</div>
              <div className="text-[#10b981] font-semibold mt-0.5">
                {cur}{analysis.plan.tp2.toFixed(2)}{' '}
                <span className="text-[10px] opacity-80">(+%{analysis.plan.tp2Pct})</span>
              </div>
            </div>
          </div>
          {analysis.direction === 'NÖTR' && (
            <p className="mt-2 text-[10px] text-amber-400/90">
              Piyasa kararsız bölgede; yeni pozisyon için kırılım veya daha net onay beklenebilir.
            </p>
          )}
        </div>

        {/* Tahtacı (Büyük Oyuncu) Toplama Tahmini */}
        {tahtaci && (
          <div className="rounded-lg border border-[#2a2e39] bg-[#0f131d] p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                <Radar className="w-3.5 h-3.5 text-fuchsia-400" />
                Tahtacı Toplama Tahmini
              </div>
              <span
                className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                  tahtaci.phase === 'TOPLAMA'
                    ? 'bg-[#26a69a]/15 text-[#26a69a] border-[#26a69a]/40'
                    : tahtaci.phase === 'DAĞITMA'
                      ? 'bg-[#ef5350]/15 text-[#ef5350] border-[#ef5350]/40'
                      : 'bg-slate-600/20 text-slate-300 border-slate-500/40'
                }`}
              >
                {tahtaci.phase}
              </span>
            </div>

            {/* İki ayrı oran: elinde tuttuğu tahmini hisse oranı + dağıtım oranı */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg p-2.5 border border-[#26a69a]/40 bg-[#26a69a]/10">
                <div className="text-[9.5px] text-slate-300 uppercase tracking-wide leading-tight">
                  Elinde Tutulan (Tahmini)
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#26a69a] mt-0.5">
                  %{tahtaci.heldPct}
                </div>
                <div className="text-[9px] text-slate-500 leading-snug mt-0.5">
                  Fiili dolaşımdaki payın tahmini oranı
                </div>
              </div>
              <div className="rounded-lg p-2.5 border border-[#ef5350]/40 bg-[#ef5350]/10">
                <div className="text-[9.5px] text-slate-300 uppercase tracking-wide leading-tight">
                  Dağıtım Oranı (Tahmini)
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#ef5350] mt-0.5">
                  %{tahtaci.distributionPct}
                </div>
                <div className="text-[9px] text-slate-500 leading-snug mt-0.5">
                  Fiili dolaşımın dağıtılan tahmini oranı
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-between items-center gap-x-2 gap-y-0.5 text-[9px] font-mono text-slate-500 mt-1.5">
              <span>
                Son {Math.max(1, Math.round((tahtaci.lookbackDays ?? 365) / 365))} yıl · {tahtaci.lookback} mum
                {tahtaci.dominance ? ` · Hakimiyet ${tahtaci.dominance}` : ''}
              </span>
              <span>
                Güven %{tahtaci.confidence} · Devir {tahtaci.turnover.toFixed(1)}x
              </span>
            </div>

            <div className="mt-2">
              <div className="flex justify-between text-[9px] font-mono text-slate-400 mb-1">
                <span className="text-[#ef5350]">DAĞITMA (-100)</span>
                <span className="text-white font-semibold">
                  Skor: {tahtaci.score > 0 ? '+' : ''}
                  {tahtaci.score}
                </span>
                <span className="text-[#26a69a]">TOPLAMA (+100)</span>
              </div>
              <div className="relative h-2 rounded-full bg-gradient-to-r from-[#ef5350] via-[#475569] to-[#26a69a]">
                <div
                  style={{ left: `${tahtaciMarkerLeft}%` }}
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#0d1017] shadow"
                />
              </div>
            </div>

            <div className="mt-2 pt-2 border-t border-[#2a2e39]/60 grid grid-cols-2 gap-1.5 font-mono text-[10px] tabular-nums">
              <div className="rounded bg-[#131722] border border-[#2a2e39]/70 px-2 py-1.5">
                <div className="text-[9px] font-sans text-slate-400">Para Akışı (CMF)</div>
                <div className={tahtaci.moneyFlowRatio >= 0 ? 'text-[#26a69a]' : 'text-[#ef5350]'}>
                  {tahtaci.moneyFlowRatio.toFixed(3)}
                </div>
              </div>
              <div className="rounded bg-[#131722] border border-[#2a2e39]/70 px-2 py-1.5">
                <div className="text-[9px] font-sans text-slate-400">OBV Eğilimi</div>
                <div className={tahtaci.obvRatio >= 0 ? 'text-[#26a69a]' : 'text-[#ef5350]'}>
                  {tahtaci.obvRatio >= 0 ? '+' : ''}
                  {(tahtaci.obvRatio * 100).toFixed(0)}%
                </div>
              </div>
              <div className="rounded bg-[#131722] border border-[#2a2e39]/70 px-2 py-1.5">
                <div className="text-[9px] font-sans text-slate-400">Net Hacim Eğilimi</div>
                <div
                  className={
                    (tahtaci.netVolumeRatio ?? 0) >= 0 ? 'text-[#26a69a]' : 'text-[#ef5350]'
                  }
                >
                  {(tahtaci.netVolumeRatio ?? 0) >= 0 ? '+' : ''}
                  {((tahtaci.netVolumeRatio ?? 0) * 100).toFixed(0)}%
                </div>
              </div>
              <div className="rounded bg-[#131722] border border-[#2a2e39]/70 px-2 py-1.5">
                <div className="text-[9px] font-sans text-slate-400">Emilim (Absorpsiyon)</div>
                <div className="text-slate-200">{(tahtaci.absorption * 100).toFixed(0)}%</div>
              </div>
              <div className="rounded bg-[#131722] border border-[#2a2e39]/70 px-2 py-1.5">
                <div className="text-[9px] font-sans text-slate-400">Dağıtım Baskısı</div>
                <div className="text-slate-200">
                  {((tahtaci.distributionPressure ?? 0) * 100).toFixed(0)}%
                </div>
              </div>
            </div>

            <p className="mt-2 text-[10.5px] leading-relaxed text-slate-300">{tahtaci.summary}</p>
            <p className="mt-1.5 text-[9px] text-slate-500 leading-snug">
              Tahmin son 5 yıla kadarki mevcut günlük fiyat ve hacim verisi ile fiili dolaşımdaki pay sayısı kullanılarak hesaplanır
              {tahtaci.floatEstimated ? ' (dolaşım verisi alınamadı, yaklaşık devir hızı kullanıldı)' : ''}; gerçek takas
              verisi değildir.
            </p>
          </div>
        )}

        {/* Dönem Getirileri Kartı */}
        <div className="rounded-lg border border-[#2a2e39] bg-[#0f131d] p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-white">Dönem Getirileri</span>
            <span className="text-[9px] text-slate-500">Fiyat değişimi</span>
          </div>
          <div className="grid grid-cols-5 gap-1 text-center font-mono tabular-nums">
            {([
              { label: 'Günlük', value: performance?.daily },
              { label: 'Aylık', value: performance?.monthly },
              { label: '3 Aylık', value: performance?.threeMonth },
              { label: '6 Aylık', value: performance?.sixMonth },
              { label: 'Yıllık', value: performance?.yearly },
            ] as const).map((p) => {
              const available = p.value !== null && p.value !== undefined && Number.isFinite(p.value);
              const up = available && (p.value as number) >= 0;
              return (
                <div key={p.label} className="rounded bg-[#131722] border border-[#2a2e39]/70 px-1 py-1.5">
                  <div className="text-[8.5px] font-sans text-slate-400">{p.label}</div>
                  <div
                    className={`text-[11px] font-semibold mt-0.5 ${
                      !available ? 'text-slate-500' : up ? 'text-[#26a69a]' : 'text-[#ef5350]'
                    }`}
                  >
                    {available ? `${up ? '+' : ''}${(p.value as number).toFixed(2)}%` : '—'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Risk & Pozisyon Boyutu Hesaplayıcı */}
        <div className="rounded-lg border border-[#2a2e39] bg-[#0f131d] p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white mb-2">
            <Calculator className="w-3.5 h-3.5 text-amber-400" />
            Pozisyon Boyutu Hesaplayıcı
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[10px] text-slate-400">
              Sermaye ({cur})
              <input
                type="number"
                min={100}
                step={500}
                value={accountSize}
                onChange={(e) => setAccountSize(Math.max(100, Number(e.target.value) || 0))}
                className="mt-1 w-full bg-[#131722] border border-[#2a2e39] rounded px-2 py-1 text-xs font-mono text-white focus:outline-none focus:border-[#2962ff]"
              />
            </label>
            <label className="text-[10px] text-slate-400">
              İşlem Riski (%)
              <input
                type="number"
                min={0.2}
                max={10}
                step={0.1}
                value={riskPct}
                onChange={(e) => setRiskPct(Math.max(0.1, Math.min(20, Number(e.target.value) || 1)))}
                className="mt-1 w-full bg-[#131722] border border-[#2a2e39] rounded px-2 py-1 text-xs font-mono text-white focus:outline-none focus:border-[#2962ff]"
              />
            </label>
          </div>
          <div className="mt-2 pt-2 border-t border-[#2a2e39]/60 grid grid-cols-3 gap-1 text-center font-mono text-[11px] tabular-nums">
            <div>
              <div className="text-[9px] font-sans text-slate-400">Önerilen Adet</div>
              <div className="text-white font-semibold">{shares}</div>
            </div>
            <div>
              <div className="text-[9px] font-sans text-slate-400">Pozisyon ({cur})</div>
              <div className="text-slate-200 font-semibold">{cur}{posValue.toLocaleString('en-US', { maximumFractionDigits: 0 })}</div>
            </div>
            <div>
              <div className="text-[9px] font-sans text-slate-400">Maks Risk ({cur})</div>
              <div className="text-[#ef5350] font-semibold">{cur}{riskUsd.toFixed(0)}</div>
            </div>
          </div>
        </div>

        {/* AI Özet & Opsiyonel Gemini LLM Yorumu */}
        <div className="rounded-lg border border-[#2a2e39] bg-[#0f131d] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-white">AI Analiz Yorumu</span>
            <button
              onClick={() => setShowKeyBox((v) => !v)}
              className="flex items-center gap-1 text-[10px] text-[#60a5fa] hover:text-blue-300 cursor-pointer"
            >
              <KeyRound className="w-3 h-3" />
              Gemini LLM
              {showKeyBox ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-300">{analysis.summary}</p>
          <ul className="space-y-1 text-[10.5px] text-slate-400 list-disc list-inside">
            {analysis.reasoning.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>

          {showKeyBox && (
            <div className="pt-2 border-t border-[#2a2e39]/70 space-y-2">
              <input
                type="password"
                placeholder="Gemini API Key (isteğe bağlı, sadece tarayıcıda saklanır)"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                className="w-full bg-[#131722] border border-[#2a2e39] rounded px-2.5 py-1.5 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2962ff]"
              />
              <button
                onClick={runGeminiExplain}
                disabled={llmLoading}
                className="w-full py-1.5 rounded bg-[#2962ff] hover:bg-[#1e53e5] disabled:opacity-60 text-white text-[11px] font-semibold transition cursor-pointer"
              >
                {llmLoading ? 'Gemini analiz ediyor...' : 'Gemini AI Derin Yorum Al'}
              </button>
              {llmError && <p className="text-[10px] text-[#ef5350]">{llmError}</p>}
              {llmText && (
                <div className="p-2.5 rounded bg-[#131722] border border-[#2962ff]/40 text-[11px] text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {llmText}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Teknik Gösterge Sinyalleri */}
        <div className="rounded-lg border border-[#2a2e39] bg-[#0f131d] p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white mb-2">
            <Activity className="w-3.5 h-3.5 text-[#26a69a]" />
            Teknik İndikatör Kırılımı
          </div>
          <div className="space-y-2">
            {analysis.signals.map((sig) => (
              <div
                key={sig.name}
                className="bg-[#131722] rounded p-2 border border-[#2a2e39]/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-100">{sig.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono text-slate-400">{sig.value}</span>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                        sig.signal === 'LONG'
                          ? 'bg-[#26a69a]/20 text-[#26a69a]'
                          : sig.signal === 'SHORT'
                            ? 'bg-[#ef5350]/20 text-[#ef5350]'
                            : 'bg-slate-600/25 text-slate-300'
                      }`}
                    >
                      {sig.signal}
                    </span>
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 mt-1 leading-snug">{sig.note}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Destek / Direnç */}
        <div className="rounded-lg border border-[#2a2e39] bg-[#0f131d] p-3">
          <h3 className="text-[11px] font-semibold text-white mb-2">Destek &amp; Direnç Seviyeleri</h3>
          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
            <div>
              <div className="text-[9px] font-sans text-[#26a69a] uppercase mb-1">Destekler</div>
              {analysis.supports.length ? (
                analysis.supports.map((s, i) => (
                  <div key={i} className="flex justify-between py-0.5 border-b border-[#2a2e39]/40">
                    <span className="text-slate-300">S{i + 1}</span>
                    <span className="text-[#26a69a]">{cur}{s.price.toFixed(2)}</span>
                  </div>
                ))
              ) : (
                <div className="text-[10px] font-sans text-slate-500">Yakın seviye yok</div>
              )}
            </div>
            <div>
              <div className="text-[9px] font-sans text-[#ef5350] uppercase mb-1">Dirençler</div>
              {analysis.resistances.length ? (
                analysis.resistances.map((r, i) => (
                  <div key={i} className="flex justify-between py-0.5 border-b border-[#2a2e39]/40">
                    <span className="text-slate-300">R{i + 1}</span>
                    <span className="text-[#ef5350]">{cur}{r.price.toFixed(2)}</span>
                  </div>
                ))
              ) : (
                <div className="text-[10px] font-sans text-slate-500">Yakın seviye yok</div>
              )}
            </div>
          </div>
        </div>

        {/* Uyarı */}
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/5 p-2.5 text-[10px] text-amber-200/80 leading-relaxed">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
          <span>{analysis.disclaimer}</span>
        </div>
      </div>
    </aside>
  );
}
