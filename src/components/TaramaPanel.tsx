import { useState } from 'react';
import { Radar, Flame, TrendingUp, TrendingDown, ArrowLeft, ChevronRight } from 'lucide-react';
import EmaProScanView from './EmaProScanView';
import BistTaramaView from './BistTaramaView';

interface TaramaPanelProps {
  activeSymbol: string;
  onSelect: (symbol: string) => void;
}

type ScanKey = 'ema' | 'alim' | 'satis' | 'dip';

const SCANS: {
  key: ScanKey;
  name: string;
  short: string;
  desc: string;
  source: string;
  badge: string;
  iconBg: string;
  icon: typeof Radar;
  tabActive: string;
}[] = [
  {
    key: 'ema',
    name: 'EMA Pro v2 Taraması',
    short: 'EMA Pro v2',
    desc: 'BIST 100 EMA Pro v2 — Erken Satış Önleyici (PhillipCapital). AL / SAT / STOP ve açık pozisyon sinyalleri.',
    source: 'tatrama.txt',
    badge: 'bg-[#2962ff]/20 text-[#60a5fa] border border-[#2962ff]/40',
    iconBg: 'from-[#2962ff] to-[#26a69a]',
    icon: Radar,
    tabActive: 'bg-[#2962ff]/20 text-[#60a5fa] border-[#2962ff]/50',
  },
  {
    key: 'alim',
    name: 'Alım Patlaması',
    short: 'Alım Patlaması',
    desc: 'Hacim / 20 günlük ortalama ≥ 2.5x ve yeşil mum (kapanış ≥ açılış). Tüm BIST taranır.',
    source: 'Hacim Patlaması.txt',
    badge: 'bg-teal-500/20 text-teal-300 border border-teal-500/40',
    iconBg: 'from-[#26a69a] to-teal-500',
    icon: TrendingUp,
    tabActive: 'bg-[#26a69a]/20 text-[#26a69a] border-[#26a69a]/50',
  },
  {
    key: 'satis',
    name: 'Satış Patlaması',
    short: 'Satış Patlaması',
    desc: 'Hacim / 20 günlük ortalama ≥ 2.5x ve kırmızı mum (kapanış < açılış). Tüm BIST taranır.',
    source: 'Hacim Patlaması.txt',
    badge: 'bg-red-500/20 text-red-300 border border-red-500/40',
    iconBg: 'from-[#ef5350] to-rose-500',
    icon: TrendingDown,
    tabActive: 'bg-[#ef5350]/20 text-[#ef5350] border-[#ef5350]/50',
  },
  {
    key: 'dip',
    name: 'Dip Taraması',
    short: 'Dip Taraması',
    desc: 'SuperTrend dipten dönüş (son 5 bar) + hacim oranı ≥ 0.8 + fiyat VWMA 20 üstünde. 16 grup BIST hissesi.',
    source: 'dip_tarama.txt',
    badge: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40',
    iconBg: 'from-emerald-500 to-[#26a69a]',
    icon: TrendingUp,
    tabActive: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
  },
];

export default function TaramaPanel({ activeSymbol, onSelect }: TaramaPanelProps) {
  const [scan, setScan] = useState<ScanKey | null>(null);

  // Tarama seçim ekranı: tarama isimleri listelenir, tıklayınca o taramaya girilir
  if (!scan) {
    return (
      <section className="h-full flex flex-col bg-[#131722] border border-[#2a2e39] rounded-lg overflow-hidden">
        <div className="shrink-0 px-3 py-2.5 border-b border-[#2a2e39] bg-[#0f131d]">
          <h2 className="text-xs font-bold text-white tracking-wide uppercase">Taramalar</h2>
          <p className="text-[10px] text-slate-400 mt-0.5">
            Bir taramanın sonuçlarını görmek için tarama adına tıklayın.
          </p>
        </div>
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {SCANS.map((s) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.key}
                  onClick={() => setScan(s.key)}
                  className="group text-left bg-[#0f131d] hover:bg-[#1b2030] border border-[#2a2e39] hover:border-[#2962ff]/60 rounded-lg p-3.5 transition cursor-pointer flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-9 h-9 rounded-md bg-gradient-to-br ${s.iconBg} flex items-center justify-center shrink-0`}
                    >
                      <Icon className="w-4.5 h-4.5 text-white" />
                    </div>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${s.badge}`}
                    >
                      {s.source}
                    </span>
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white flex items-center gap-1.5">
                      {s.name}
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#60a5fa] transition" />
                    </div>
                    <p className="text-[10.5px] text-slate-400 mt-1 leading-relaxed">{s.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="h-full flex flex-col gap-2 min-h-0">
      {/* Üst bar: geri butonu + tarama sekmeleri */}
      <div className="shrink-0 flex items-center gap-1.5 flex-wrap bg-[#131722] border border-[#2a2e39] rounded-lg px-2 py-1.5">
        <button
          onClick={() => setScan(null)}
          className="flex items-center gap-1 px-2 py-1 rounded bg-[#1e222d] hover:bg-[#2a2e39] border border-[#2a2e39] text-[11px] font-semibold text-slate-200 transition cursor-pointer"
          title="Tarama listesine dön"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Taramalar
        </button>
        <span className="h-4 w-px bg-[#2a2e39] mx-0.5" />
        <div className="flex items-center gap-1 flex-wrap">
          {SCANS.map((s) => (
            <button
              key={s.key}
              onClick={() => setScan(s.key)}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold border transition cursor-pointer ${
                scan === s.key
                  ? s.tabActive
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {s.short}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">
        {scan === 'ema' && <EmaProScanView activeSymbol={activeSymbol} onSelect={onSelect} />}
        {(scan === 'alim' || scan === 'satis' || scan === 'dip') && (
          <BistTaramaView key={scan} kind={scan} activeSymbol={activeSymbol} onSelect={onSelect} />
        )}
      </div>
    </div>
  );
}
