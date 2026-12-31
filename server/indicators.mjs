/**
 * Teknik indikatörler ve çok-faktörlü Kantitatif AI Long/Short Tahmin Motoru
 */

const round = (n, decimals = 2) => {
  if (!Number.isFinite(n)) return null;
  const f = Math.pow(10, decimals);
  return Math.round(n * f) / f;
};

export function calculateSMA(values, period) {
  const result = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) result[i] = sum / period;
  }
  return result;
}

export function calculateEMA(values, period) {
  const result = new Array(values.length).fill(null);
  if (values.length < period) return result;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let prev = sum / period;
  result[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    result[i] = prev;
  }
  return result;
}

export function calculateRSI(closes, period = 14) {
  const result = new Array(closes.length).fill(null);
  if (closes.length <= period) return result;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return result;
}

export function calculateMACD(closes, fast = 12, slow = 26, signalPeriod = 9) {
  const emaFast = calculateEMA(closes, fast);
  const emaSlow = calculateEMA(closes, slow);
  const macdLine = new Array(closes.length).fill(null);
  const validValues = [];
  const validIndices = [];

  for (let i = 0; i < closes.length; i++) {
    if (emaFast[i] !== null && emaSlow[i] !== null) {
      const val = emaFast[i] - emaSlow[i];
      macdLine[i] = val;
      validValues.push(val);
      validIndices.push(i);
    }
  }

  const signalValid = calculateEMA(validValues, signalPeriod);
  const signalLine = new Array(closes.length).fill(null);
  const histogram = new Array(closes.length).fill(null);

  for (let j = 0; j < validIndices.length; j++) {
    const idx = validIndices[j];
    if (signalValid[j] !== null) {
      signalLine[idx] = signalValid[j];
      histogram[idx] = macdLine[idx] - signalValid[j];
    }
  }

  return { macdLine, signalLine, histogram };
}

export function calculateBollingerBands(closes, period = 20, mult = 2) {
  const middle = calculateSMA(closes, period);
  const upper = new Array(closes.length).fill(null);
  const lower = new Array(closes.length).fill(null);

  for (let i = period - 1; i < closes.length; i++) {
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = closes[j] - middle[i];
      variance += d * d;
    }
    const std = Math.sqrt(variance / period);
    upper[i] = middle[i] + mult * std;
    lower[i] = middle[i] - mult * std;
  }

  return { upper, middle, lower };
}

export function calculateATR(candles, period = 14) {
  const result = new Array(candles.length).fill(null);
  if (candles.length <= period) return result;

  const tr = new Array(candles.length).fill(0);
  tr[0] = candles[0].high - candles[0].low;
  for (let i = 1; i < candles.length; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    const pc = candles[i - 1].close;
    tr[i] = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
  }

  let sum = 0;
  for (let i = 1; i <= period; i++) sum += tr[i];
  let prev = sum / period;
  result[period] = prev;
  for (let i = period + 1; i < candles.length; i++) {
    prev = (prev * (period - 1) + tr[i]) / period;
    result[i] = prev;
  }
  return result;
}

export function calculateStochastic(candles, kPeriod = 14, dPeriod = 3) {
  const k = new Array(candles.length).fill(null);
  for (let i = kPeriod - 1; i < candles.length; i++) {
    let lowest = Infinity;
    let highest = -Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (candles[j].low < lowest) lowest = candles[j].low;
      if (candles[j].high > highest) highest = candles[j].high;
    }
    k[i] = highest === lowest ? 50 : ((candles[i].close - lowest) / (highest - lowest)) * 100;
  }

  const d = new Array(candles.length).fill(null);
  for (let i = kPeriod - 1 + dPeriod - 1; i < candles.length; i++) {
    let sum = 0;
    let count = 0;
    for (let j = i - dPeriod + 1; j <= i; j++) {
      if (k[j] !== null) {
        sum += k[j];
        count++;
      }
    }
    if (count === dPeriod) d[i] = sum / dPeriod;
  }

  return { k, d };
}

export function calculateStochRSI(closes, rsiPeriod = 14, stochPeriod = 14, kSmooth = 3, dSmooth = 3) {
  const rsi = calculateRSI(closes, rsiPeriod);
  const rawK = new Array(closes.length).fill(null);
  for (let i = 0; i < closes.length; i++) {
    if (i < stochPeriod) continue;
    let min = Infinity;
    let max = -Infinity;
    let valid = true;
    for (let j = i - stochPeriod + 1; j <= i; j++) {
      if (rsi[j] === null) {
        valid = false;
        break;
      }
      if (rsi[j] < min) min = rsi[j];
      if (rsi[j] > max) max = rsi[j];
    }
    if (!valid) continue;
    rawK[i] = max === min ? 50 : ((rsi[i] - min) / (max - min)) * 100;
  }
  const smooth = (arr, period) => {
    const out = new Array(arr.length).fill(null);
    for (let i = 0; i < arr.length; i++) {
      let sum = 0;
      let count = 0;
      for (let j = i - period + 1; j <= i; j++) {
        if (j >= 0 && arr[j] !== null) {
          sum += arr[j];
          count++;
        }
      }
      if (count === period) out[i] = sum / period;
    }
    return out;
  };
  const k = smooth(rawK, kSmooth);
  const d = smooth(k, dSmooth);
  return { k, d };
}

export function calculateADX(candles, period = 14) {
  const len = candles.length;
  const adx = new Array(len).fill(null);
  const plusDI = new Array(len).fill(null);
  const minusDI = new Array(len).fill(null);
  if (len <= period + 1) return { adx, plusDI, minusDI };

  const tr = new Array(len).fill(0);
  const plusDM = new Array(len).fill(0);
  const minusDM = new Array(len).fill(0);
  for (let i = 1; i < len; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    const ph = candles[i - 1].high;
    const pl = candles[i - 1].low;
    const pc = candles[i - 1].close;
    tr[i] = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    const upMove = h - ph;
    const downMove = pl - l;
    plusDM[i] = upMove > downMove && upMove > 0 ? upMove : 0;
    minusDM[i] = downMove > upMove && downMove > 0 ? downMove : 0;
  }

  let trS = 0;
  let pS = 0;
  let mS = 0;
  for (let i = 1; i <= period; i++) {
    trS += tr[i];
    pS += plusDM[i];
    mS += minusDM[i];
  }

  const dx = new Array(len).fill(null);
  const calcAt = (i) => {
    const pdi = trS === 0 ? 0 : (pS / trS) * 100;
    const mdi = trS === 0 ? 0 : (mS / trS) * 100;
    plusDI[i] = pdi;
    minusDI[i] = mdi;
    dx[i] = pdi + mdi === 0 ? 0 : (Math.abs(pdi - mdi) / (pdi + mdi)) * 100;
  };
  calcAt(period);
  for (let i = period + 1; i < len; i++) {
    trS = trS - trS / period + tr[i];
    pS = pS - pS / period + plusDM[i];
    mS = mS - mS / period + minusDM[i];
    calcAt(i);
  }

  let dxSum = 0;
  let count = 0;
  for (let i = period; i < len; i++) {
    if (dx[i] === null) continue;
    if (count < period) {
      dxSum += dx[i];
      count++;
      if (count === period) adx[i] = dxSum / period;
    } else {
      adx[i] = (adx[i - 1] * (period - 1) + dx[i]) / period;
    }
  }
  return { adx, plusDI, minusDI };
}

export function calculateIchimoku(candles, tenkanP = 9, kijunP = 26, senkouBP = 52, shift = 26) {
  const len = candles.length;
  const midRange = (endIdx, period) => {
    if (endIdx - period + 1 < 0) return null;
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = endIdx - period + 1; j <= endIdx; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    return (hi + lo) / 2;
  };
  const tenkan = new Array(len).fill(null);
  const kijun = new Array(len).fill(null);
  const spanA = new Array(len).fill(null);
  const spanB = new Array(len).fill(null);
  for (let i = 0; i < len; i++) {
    tenkan[i] = midRange(i, tenkanP);
    kijun[i] = midRange(i, kijunP);
    if (tenkan[i] !== null && kijun[i] !== null) spanA[i] = (tenkan[i] + kijun[i]) / 2;
    spanB[i] = midRange(i, senkouBP);
  }
  return { tenkan, kijun, spanA, spanB, shift };
}

export function calculateVWAP(candles, period = 20) {
  const len = candles.length;
  const out = new Array(len).fill(null);
  let pvSum = 0;
  let vSum = 0;
  const tp = candles.map((c) => (c.high + c.low + c.close) / 3);
  for (let i = 0; i < len; i++) {
    const vol = candles[i].volume || 0;
    pvSum += tp[i] * vol;
    vSum += vol;
    if (i >= period) {
      const oldVol = candles[i - period].volume || 0;
      pvSum -= tp[i - period] * oldVol;
      vSum -= oldVol;
    }
    if (vSum > 0) out[i] = pvSum / vSum;
  }
  return out;
}

export function calculateParabolicSAR(candles, step = 0.02, maxStep = 0.2) {
  const len = candles.length;
  const out = new Array(len).fill(null);
  if (len < 2) return out;
  let isUp = candles[1].close >= candles[0].close;
  let af = step;
  let ep = isUp ? candles[0].high : candles[0].low;
  let sar = isUp ? candles[0].low : candles[0].high;
  out[0] = sar;
  for (let i = 1; i < len; i++) {
    sar = sar + af * (ep - sar);
    if (isUp) {
      const prevLow = candles[i - 1].low;
      const prev2Low = i >= 2 ? candles[i - 2].low : prevLow;
      sar = Math.min(sar, prevLow, prev2Low);
      if (candles[i].low < sar) {
        isUp = false;
        sar = ep;
        ep = candles[i].low;
        af = step;
      } else if (candles[i].high > ep) {
        ep = candles[i].high;
        af = Math.min(maxStep, af + step);
      }
    } else {
      const prevHigh = candles[i - 1].high;
      const prev2High = i >= 2 ? candles[i - 2].high : prevHigh;
      sar = Math.max(sar, prevHigh, prev2High);
      if (candles[i].high > sar) {
        isUp = true;
        sar = ep;
        ep = candles[i].high;
        af = step;
      } else if (candles[i].low < ep) {
        ep = candles[i].low;
        af = Math.min(maxStep, af + step);
      }
    }
    out[i] = sar;
  }
  return out;
}

/**
 * Basit Elliott Dalga tespiti: zigzag (salınım) noktalarını bulur ve
 * 1-2-3-4-5 / A-B-C dalga etiketleriyle işaretler.
 */
export function calculateElliottWaves(candles, thresholdPct = 0.035, decimals = 2) {
  const len = candles.length;
  const pivots = [];
  if (len < 10) return { linePoints: [], markers: [] };

  let dir = 1;
  let lastHigh = candles[0].high;
  let lastHighIdx = 0;
  let lastLow = candles[0].low;
  let lastLowIdx = 0;

  for (let i = 1; i < len; i++) {
    const c = candles[i];
    if (dir >= 0) {
      if (c.high >= lastHigh) {
        lastHigh = c.high;
        lastHighIdx = i;
      } else if (lastHigh - c.low >= lastHigh * thresholdPct) {
        pivots.push({ idx: lastHighIdx, type: 'H', price: lastHigh });
        dir = -1;
        lastLow = c.low;
        lastLowIdx = i;
      }
    } else {
      if (c.low <= lastLow) {
        lastLow = c.low;
        lastLowIdx = i;
      } else if (c.high - lastLow >= lastLow * thresholdPct) {
        pivots.push({ idx: lastLowIdx, type: 'L', price: lastLow });
        dir = 1;
        lastHigh = c.high;
        lastHighIdx = i;
      }
    }
  }
  // Güncel uç noktayı da ekle
  if (dir >= 0) pivots.push({ idx: lastHighIdx, type: 'H', price: lastHigh });
  else pivots.push({ idx: lastLowIdx, type: 'L', price: lastLow });

  const labels = ['1', '2', '3', '4', '5', 'A', 'B', 'C'];
  const recent = pivots.filter((p) => p.idx >= len - 230);

  // Etiketleri son pivottan geriye doğru döngüye hizala (güncel dalga son etiket olsun)
  const markers = [];
  const linePoints = [];
  for (let k = 0; k < recent.length; k++) {
    const p = recent[k];
    const offsetFromEnd = recent.length - 1 - k;
    const label = labels[(labels.length - 1 - offsetFromEnd + labels.length * 10) % labels.length];
    const time = candles[p.idx].time;
    markers.push({
      time,
      position: p.type === 'H' ? 'aboveBar' : 'belowBar',
      color: p.type === 'H' ? '#f97316' : '#22d3ee',
      shape: 'circle',
      text: label,
    });
    linePoints.push({ time, value: round(p.price, decimals) });
  }
  return { markers, linePoints };
}

/**
 * Z-Score: fiyatın SMA(20)'den kaç standart sapma uzakta olduğu.
 */
export function calculateZScore(closes, period = 20) {
  const len = closes.length;
  const out = new Array(len).fill(null);
  const sma = calculateSMA(closes, period);
  for (let i = period - 1; i < len; i++) {
    const mean = sma[i];
    if (mean === null) continue;
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = closes[j] - mean;
      variance += d * d;
    }
    const std = Math.sqrt(variance / period);
    out[i] = std > 0 ? (closes[i] - mean) / std : 0;
  }
  return out;
}

/**
 * SuperTrend (10, 3): ATR bazlı trend takip göstergesi.
 * Dönüş: { line, dir } — dir: 1 yükseliş, -1 düşüş
 */
export function calculateSuperTrend(candles, period = 10, multiplier = 3) {
  const len = candles.length;
  const line = new Array(len).fill(null);
  const dir = new Array(len).fill(0);
  const atr = calculateATR(candles, period);
  let finalUpper = null;
  let finalLower = null;
  let trend = 1;

  for (let i = 0; i < len; i++) {
    const a = atr[i];
    if (a === null) continue;
    const hl2 = (candles[i].high + candles[i].low) / 2;
    const basicUpper = hl2 + multiplier * a;
    const basicLower = hl2 - multiplier * a;
    const prevClose = i > 0 ? candles[i - 1].close : candles[i].close;

    if (finalUpper === null) {
      finalUpper = basicUpper;
      finalLower = basicLower;
    } else {
      finalUpper = basicUpper < finalUpper || prevClose > finalUpper ? basicUpper : finalUpper;
      finalLower = basicLower > finalLower || prevClose < finalLower ? basicLower : finalLower;
    }

    if (trend === 1 && candles[i].close < finalLower) trend = -1;
    else if (trend === -1 && candles[i].close > finalUpper) trend = 1;

    line[i] = trend === 1 ? finalLower : finalUpper;
    dir[i] = trend;
  }
  return { line, dir };
}

/**
 * Vortex Indicator (14): VI+ ve VI- trend dönüş göstergesi.
 */
export function calculateVortex(candles, period = 14) {
  const len = candles.length;
  const plus = new Array(len).fill(null);
  const minus = new Array(len).fill(null);
  if (len <= period) return { plus, minus };
  const vmPlus = new Array(len).fill(0);
  const vmMinus = new Array(len).fill(0);
  const tr = new Array(len).fill(0);
  for (let i = 1; i < len; i++) {
    vmPlus[i] = Math.abs(candles[i].high - candles[i - 1].low);
    vmMinus[i] = Math.abs(candles[i].low - candles[i - 1].high);
    const pc = candles[i - 1].close;
    tr[i] = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - pc),
      Math.abs(candles[i].low - pc)
    );
  }
  for (let i = period; i < len; i++) {
    let sP = 0;
    let sM = 0;
    let sTr = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sP += vmPlus[j];
      sM += vmMinus[j];
      sTr += tr[j];
    }
    plus[i] = sTr > 0 ? sP / sTr : null;
    minus[i] = sTr > 0 ? sM / sTr : null;
  }
  return { plus, minus };
}

/**
 * Otomatik Lineer Regresyon Kanalı:
 * Son N mum üzerinden TEK bir doğrusal regresyon doğrusu (düz eğimli orta çizgi)
 * ve ona paralel ±k standart sapma üst/alt kanal çizgileri üretir.
 * Eğim pozitifse kanal yukarı, negatifse aşağı eğimli otomatik ayarlanır.
 */
export function calculateLinearRegressionChannel(candles, period = 100, mult = 2) {
  const len = candles.length;
  const center = new Array(len).fill(null);
  const upper = new Array(len).fill(null);
  const lower = new Array(len).fill(null);
  if (len < 3) return { center, upper, lower, slope: 0, trend: 'up' };
  const p = Math.min(period, len);
  const start = len - p;

  let sumX = 0;
  let sumY = 0;
  for (let j = 0; j < p; j++) {
    sumX += j;
    sumY += candles[start + j].close;
  }
  const meanX = sumX / p;
  const meanY = sumY / p;
  let num = 0;
  let den = 0;
  for (let j = 0; j < p; j++) {
    const dx = j - meanX;
    num += dx * (candles[start + j].close - meanY);
    den += dx * dx;
  }
  const slope = den > 0 ? num / den : 0;
  const intercept = meanY - slope * meanX;

  // Rezidüel standart sapma -> kanal genişliği
  let residSq = 0;
  for (let j = 0; j < p; j++) {
    const fit = intercept + slope * j;
    const d = candles[start + j].close - fit;
    residSq += d * d;
  }
  const std = Math.sqrt(residSq / p);
  const width = Math.max(std * mult, candles[len - 1].close * 0.002);

  for (let j = 0; j < p; j++) {
    const fit = intercept + slope * j;
    center[start + j] = fit;
    upper[start + j] = fit + width;
    lower[start + j] = fit - width;
  }

  // Trend: toplam kanal eğimi (fiyatın yüzdesi olarak)
  const totalSlopePct = meanY > 0 ? ((slope * p) / meanY) * 100 : 0;
  const trend = totalSlopePct >= 0 ? 'up' : 'down';
  return { center, upper, lower, slope, totalSlopePct, trend };
}

/**
 * Awesome Oscillator: SMA(median, 5) - SMA(median, 34)
 */
export function calculateAwesomeOscillator(candles, fast = 5, slow = 34) {
  const len = candles.length;
  const median = candles.map((c) => (c.high + c.low) / 2);
  const smaFast = calculateSMA(median, fast);
  const smaSlow = calculateSMA(median, slow);
  const out = new Array(len).fill(null);
  for (let i = 0; i < len; i++) {
    if (smaFast[i] !== null && smaSlow[i] !== null) out[i] = smaFast[i] - smaSlow[i];
  }
  return out;
}

export function calculateChaikinMoneyFlow(candles, period = 20) {
  const len = candles.length;
  const out = new Array(len).fill(null);
  const mfv = new Array(len).fill(0);
  const vol = new Array(len).fill(0);
  for (let i = 0; i < len; i++) {
    const c = candles[i];
    const range = c.high - c.low;
    const mfm = range === 0 ? 0 : ((c.close - c.low) - (c.high - c.close)) / range;
    const v = c.volume || 0;
    mfv[i] = mfm * v;
    vol[i] = v;
  }
  for (let i = period - 1; i < len; i++) {
    let sMfv = 0;
    let sVol = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sMfv += mfv[j];
      sVol += vol[j];
    }
    out[i] = sVol > 0 ? sMfv / sVol : 0;
  }
  return out;
}

export function calculateOBV(candles) {
  const len = candles.length;
  const out = new Array(len).fill(null);
  if (!len) return out;
  let obv = 0;
  out[0] = 0;
  for (let i = 1; i < len; i++) {
    if (candles[i].close > candles[i - 1].close) obv += candles[i].volume || 0;
    else if (candles[i].close < candles[i - 1].close) obv -= candles[i].volume || 0;
    out[i] = obv;
  }
  return out;
}

/**
 * Auto Fibonacci: son N mumdaki belirgin dip-zirve arasına otomatik düzeltme seviyeleri.
 */
/**
 * Tahtacı (büyük oyuncu) toplama/dağıtma tahmini — 5 YILLIK veri üzerinden.
 * - Pencere: son 1825 günlük günlük mumlar (5 yıl; veri kısaysa mevcut tüm mumlar).
 * - Elinde tuttuğu tahmini hisse oranı (heldPct) ve dağıtım oranı (distributionPct),
 *   fiili dolaşımdaki pay sayısına (floatShares) oranlanır.
 * - Yıllık fiili dolaşım devir hızı (turnover) ve emilim/dağıtım baskısı arttıkça oran doygunluğa ulaşır.
 */
export function calculateTahtaciAccumulation(candles, options = {}) {
  const opts = typeof options === 'number' ? { lookbackBars: options } : options || {};
  const lookbackDays = opts.lookbackDays ?? 1825;
  const floatShares = Number.isFinite(opts.floatShares) && opts.floatShares > 0 ? opts.floatShares : null;

  if (!candles || candles.length < 10) return null;

  // Aynı güne ait mumları tek mumda birleştir (gün başına 1 mum)
  const byDay = new Map();
  for (const c of candles) {
    if (!Number.isFinite(c?.time)) continue;
    const day = Math.floor(c.time / 86400);
    const prev = byDay.get(day);
    if (!prev) {
      byDay.set(day, { ...c });
    } else {
      prev.high = Math.max(prev.high, c.high);
      prev.low = Math.min(prev.low, c.low);
      prev.close = c.close;
      prev.volume = c.volume;
    }
  }
  const daily = Array.from(byDay.values()).sort((a, b) => a.time - b.time);
  if (daily.length < 10) return null;

  // Son 5 yıllık mum sayısı: son mumdan geriye 1825 gün içindeki günlük mum adedi
  // (hisse 5 yıldan gençse mevcut tüm geçmiş kullanılır)
  const lastTime = daily[daily.length - 1].time;
  const cutoff = lastTime - lookbackDays * 86400;
  let yearStart = daily.findIndex((c) => c.time >= cutoff);
  if (yearStart < 0) yearStart = 0;
  let annualCount = daily.length - yearStart;
  if (annualCount < 10) {
    yearStart = Math.max(0, daily.length - 10);
    annualCount = daily.length - yearStart;
  }
  // Pencere: son 5 yıllık mum sayısı kadar son mum (lookbackBars verilirse o kadar)
  const bars = Number.isFinite(opts.lookbackBars) && opts.lookbackBars > 0
    ? Math.min(daily.length, Math.floor(opts.lookbackBars))
    : annualCount;
  const start = daily.length - bars;
  const n = bars;

  let totalVol = 0;
  let mfvSum = 0;
  let posMfv = 0;
  let negMfv = 0;
  let upVol = 0;
  let downVol = 0;
  let absorbVol = 0;
  let distVol = 0;
  let netVol = 0;
  let hi = -Infinity;
  let lo = Infinity;

  for (let i = start; i < daily.length; i++) {
    const c = daily[i];
    const vol = c.volume || 0;
    const prevClose = daily[i - 1]?.close ?? c.open;
    const range = c.high - c.low;
    const clv = range > 0 ? (c.close - c.low - (c.high - c.close)) / range : 0;
    totalVol += vol;
    mfvSum += clv * vol;
    if (clv > 0) posMfv += clv * vol;
    else negMfv += -clv * vol;
    if (c.close > prevClose) upVol += vol;
    else if (c.close < prevClose) downVol += vol;
    // Net Hacim: yükselen mumlarda +hacim, düşen mumlarda -hacim (hacim indikatörüyle aynı tanım)
    netVol += c.close >= c.open ? vol : -vol;

    if (range > 0 && vol > 0) {
      const body = Math.abs(c.close - c.open) / range;
      // Emilim: hacimli ama fiyatı aşağı bırakmayan (üst yarıda kapanan) mumlar
      if (clv > 0.15 && body < 0.6) absorbVol += vol * clv;
      // Dağıtım baskısı: hacimli ama fiyatı yukarı taşımayan (alt yarıda kapanan) mumlar
      if (clv < -0.15 && body < 0.6) distVol += vol * -clv;
    }
    hi = Math.max(hi, c.high);
    lo = Math.min(lo, c.low);
  }

  if (totalVol <= 0) return null;

  // OBV değişimi (yıllık pencere)
  let obvDelta = 0;
  for (let i = Math.max(1, start); i < daily.length; i++) {
    const vol = daily[i].volume || 0;
    if (daily[i].close > daily[i - 1].close) obvDelta += vol;
    else if (daily[i].close < daily[i - 1].close) obvDelta -= vol;
  }

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const clamp01 = (v) => clamp(v, 0, 1);

  const moneyFlowRatio = mfvSum / totalVol; // -1 .. +1 (CMF benzeri)
  const obvRatio = clamp(obvDelta / totalVol, -1, 1);
  const netVolumeRatio = clamp(netVol / totalVol, -1, 1);
  const posFlow = posMfv / totalVol;
  const negFlow = negMfv / totalVol;
  const upShare = upVol + downVol > 0 ? upVol / (upVol + downVol) : 0.5;
  const absorption = absorbVol / totalVol;
  const distributionPressure = distVol / totalVol;
  const price = daily[daily.length - 1].close;
  const rangePos = hi > lo ? (price - lo) / (hi - lo) : 0.5;

  // Yıllık fiili dolaşım devir hızı (pencere spanına göre yıllıklandırılır; float yoksa ~2.5 kat varsayılır)
  const floatEstimated = !floatShares;
  const spanYears = Math.max(0.25, (daily[daily.length - 1].time - daily[start].time) / (365.25 * 86400));
  const turnover = floatShares ? totalVol / floatShares / spanYears : 2.5;

  // İşlem canlılığı (0..1): yıllık devir hızı yükseldikçe artar, aşırı doygunluğa ulaşmaz
  const activity = floatEstimated ? 0.6 : clamp01(turnover / (turnover + 3));

  // Yıllık pencere yönü: toplama mı dağıtma mı? (tüm yıllık mumlar üzerinden)
  const recentFlow = moneyFlowRatio;
  const recentObv = obvRatio;
  const recentNetVol = netVolumeRatio;
  // Yön: para akışı + OBV + net hacim birlikte değerlendirilir
  const bias = clamp(recentFlow * 0.4 + recentObv * 0.35 + recentNetVol * 0.25, -1, 1);
  const score = Math.round(bias * 100);

  // Emilim ve dağıtım kalitesi (0..1); tipik yıllık oranlar ~0.10-0.20'ye göre normalize edilir
  const absQuality = clamp01(absorption / 0.25);
  const distQuality = clamp01(distributionPressure / 0.25);
  const accumSignal = clamp01(0.7 * clamp01(bias / 0.35) + 0.3 * absQuality);
  const distSignal = clamp01(0.7 * clamp01(-bias / 0.35) + 0.3 * distQuality);

  // İki ayrı oran: tahtacının elinde tuttuğu tahmini oran ve dağıtılan oran (fiili dolaşımın %'si)
  // Yön ve işlem canlılığı birlikte belirler; NÖTR durumda iki oran da düşük kalır.
  let heldPct = Math.round(clamp(12 + 58 * accumSignal * (0.35 + 0.65 * activity), 12, 70));
  let distributionPct = Math.round(clamp(8 + 54 * distSignal * (0.35 + 0.65 * activity), 8, 62));
  const accumulatedPct = Math.round(bias * 100);

  // Hakimiyet seviyesi: düşük oranla tahtacı hakim sayılmaz
  const dominance = heldPct >= 40 ? 'GÜÇLÜ' : heldPct >= 25 ? 'ORTA' : 'ZAYIF';

  let phase = 'NÖTR';
  if (score >= 12 && heldPct >= 25) phase = 'TOPLAMA';
  else if (score <= -12 && distributionPct >= 25) phase = 'DAĞITMA';

  const signs = [recentFlow, recentObv, recentNetVol].map((v) => Math.sign(v));
  const agreement = signs[0] !== 0 && signs[0] === signs[1] && signs[1] === signs[2] ? 8 : 0;
  const confidence = clamp(
    Math.round(45 + Math.abs(bias) * 25 + activity * 15 + agreement - (floatEstimated ? 12 : 0)),
    35,
    92
  );

  const floatNote = floatEstimated ? ' (dolaşım verisi alınamadığı için tahmini devir hızıyla)' : '';
  const dominanceNote = `Hakimiyet: ${dominance} (elinde tutulan oran %${heldPct}).`;
  const windowNote = `Son ${Math.round(lookbackDays / 365)} yıllık (${n} mum) veriye${floatNote}`;
  const summary =
    phase === 'TOPLAMA'
      ? `${windowNote} göre tahtacının elinde tuttuğu tahmini hisse oranı fiili dolaşımın %${heldPct}'i; dağıtım oranı %${distributionPct}. ${dominanceNote} Dönem verisinde alım baskısı var.`
      : phase === 'DAĞITMA'
        ? `${windowNote} göre tahtacının elinde tuttuğu tahmini hisse oranı fiili dolaşımın %${heldPct}'i; dağıtım oranı %${distributionPct}. ${dominanceNote} Dönem verisinde satış baskısı var.`
        : `${windowNote} göre tahtacının elinde tuttuğu tahmini hisse oranı fiili dolaşımın %${heldPct}'i; dağıtım oranı %${distributionPct}. ${dominanceNote} Dönem verisinde yön belirsiz.`;

  return {
    phase,
    score,
    confidence,
    accumulatedPct,
    heldPct,
    distributionPct,
    dominance,
    lookback: n,
    lookbackDays,
    turnover: round(turnover, 2),
    floatShares: floatShares || null,
    floatEstimated,
    moneyFlowRatio: round(moneyFlowRatio, 3),
    obvRatio: round(obvRatio, 3),
    netVolume: Math.round(netVol),
    netVolumeRatio: round(netVolumeRatio, 3),
    upVolShare: round(upShare, 3),
    absorption: round(absorption, 3),
    distributionPressure: round(distributionPressure, 3),
    rangePosition: round(rangePos, 3),
    summary,
  };
}

export function calculateAutoFibonacci(candles, lookback = 120, decimals = 2) {
  const slice = candles.slice(-Math.min(candles.length, lookback));
  if (slice.length < 10) return null;
  let high = -Infinity;
  let low = Infinity;
  let highIdx = 0;
  let lowIdx = 0;
  for (let i = 0; i < slice.length; i++) {
    if (slice[i].high > high) {
      high = slice[i].high;
      highIdx = i;
    }
    if (slice[i].low < low) {
      low = slice[i].low;
      lowIdx = i;
    }
  }
  const range = high - low;
  if (!(range > 0)) return null;
  // Zirve dipten sonra geldiyse yükseliş trendi (düzeltme yüksekten aşağı),
  // aksi halde düşüş trendi (düzeltme dipten yukarı).
  const trend = highIdx >= lowIdx ? 'up' : 'down';
  const ratios = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
  const levels = ratios.map((ratio) => ({
    ratio,
    price: round(trend === 'up' ? high - range * ratio : low + range * ratio, decimals),
  }));
  return {
    high: round(high, decimals),
    low: round(low, decimals),
    trend,
    levels,
  };
}

export function calculateSupportResistance(candles) {
  const lookback = Math.min(candles.length, 100);
  const slice = candles.slice(-lookback);
  const currentPrice = slice[slice.length - 1].close;
  const pivots = [];

  for (let i = 2; i < slice.length - 2; i++) {
    const c = slice[i];
    const isSwingHigh =
      c.high >= slice[i - 1].high &&
      c.high >= slice[i - 2].high &&
      c.high >= slice[i + 1].high &&
      c.high >= slice[i + 2].high;
    const isSwingLow =
      c.low <= slice[i - 1].low &&
      c.low <= slice[i - 2].low &&
      c.low <= slice[i + 1].low &&
      c.low <= slice[i + 2].low;
    if (isSwingHigh) pivots.push({ price: c.high, type: 'res' });
    if (isSwingLow) pivots.push({ price: c.low, type: 'sup' });
  }

  const cluster = (levels, tolerance = 0.012) => {
    const sorted = [...levels].sort((a, b) => a - b);
    const groups = [];
    for (const lv of sorted) {
      const lastGroup = groups[groups.length - 1];
      if (!lastGroup || Math.abs(lv - lastGroup.avg) / lastGroup.avg > tolerance) {
        groups.push({ values: [lv], avg: lv });
      } else {
        lastGroup.values.push(lv);
        lastGroup.avg = lastGroup.values.reduce((a, b) => a + b, 0) / lastGroup.values.length;
      }
    }
    return groups.map((g) => ({ price: round(g.avg), strength: g.values.length }));
  };

  const supports = cluster(pivots.filter((p) => p.price < currentPrice * 0.998).map((p) => p.price))
    .sort((a, b) => b.price - a.price)
    .slice(0, 3);

  const resistances = cluster(pivots.filter((p) => p.price > currentPrice * 1.002).map((p) => p.price))
    .sort((a, b) => a.price - b.price)
    .slice(0, 3);

  return { supports, resistances };
}

function tenkanCrossUp(tenkan, kijun, idx) {
  if (idx < 1) return 0;
  const t = tenkan[idx];
  const k = kijun[idx];
  const tp = tenkan[idx - 1];
  const kp = kijun[idx - 1];
  if ([t, k, tp, kp].some((v) => v === null)) return 0;
  if (t > k && tp <= kp) return 1;
  if (t < k && tp >= kp) return -1;
  return 0;
}

function shiftIchimokuPoints(candles, arr, shift, decimals = 2) {
  if (!candles.length) return [];
  const lastDiff = candles.length >= 2 ? candles[candles.length - 1].time - candles[candles.length - 2].time : 86400;
  const step = lastDiff > 0 ? lastDiff : 86400;
  const pts = [];
  for (let i = 0; i < candles.length; i++) {
    if (arr[i] !== null && Number.isFinite(arr[i])) {
      pts.push({ time: candles[i].time + step * shift, value: round(arr[i], decimals) });
    }
  }
  return pts;
}

function toLinePoints(candles, arr, decimals = 2) {
  const pts = [];
  for (let i = 0; i < candles.length; i++) {
    if (arr[i] !== null && Number.isFinite(arr[i])) {
      pts.push({ time: candles[i].time, value: round(arr[i], decimals) });
    }
  }
  return pts;
}

/**
 * Divergence V4 (LonesomeTheBlue - Divergence for Many Indicators v4).
 * MACD, MACD Histogram, RSI, Stoch, CCI, Momentum, OBV, VWMACD, CMF ve MFI
 * üzerinde düzenli (Regular) ve gizli (Hidden) uyumsuzlukları bulur.
 * Grafikte üst (overlay) olarak çizilecek çizgi ve etiketleri döndürür.
 */
export function calculateDivergenceV4(candles) {
  const empty = { lines: [], labels: [] };
  const n = candles.length;
  const prd = 5;
  const maxpp = 10;
  const maxbars = 100;
  if (n < 35) return empty;

  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const vols = candles.map((c) => c.volume || 0);

  const rsi = calculateRSI(closes, 14);
  const macdCalc = calculateMACD(closes, 12, 26, 9);
  const macd = macdCalc.macdLine;
  const hist = macdCalc.histogram;
  const mom = closes.map((c, i) => (i >= 10 ? c - closes[i - 10] : null));
  const tp = candles.map((c) => (c.high + c.low + c.close) / 3);
  const cci = new Array(n).fill(null);
  for (let i = 9; i < n; i++) {
    let s = 0;
    for (let j = i - 9; j <= i; j++) s += tp[j];
    const sma = s / 10;
    let md = 0;
    for (let j = i - 9; j <= i; j++) md += Math.abs(tp[j] - sma);
    md /= 10;
    cci[i] = md > 0 ? (tp[i] - sma) / (0.015 * md) : 0;
  }
  const obv = calculateOBV(candles);
  const stochRaw = new Array(n).fill(null);
  for (let i = 13; i < n; i++) {
    let hh = -Infinity;
    let ll = Infinity;
    for (let j = i - 13; j <= i; j++) {
      if (highs[j] > hh) hh = highs[j];
      if (lows[j] < ll) ll = lows[j];
    }
    stochRaw[i] = hh > ll ? ((closes[i] - ll) / (hh - ll)) * 100 : 50;
  }
  const stoch = new Array(n).fill(null);
  for (let i = 15; i < n; i++) {
    stoch[i] = (stochRaw[i] + stochRaw[i - 1] + stochRaw[i - 2]) / 3;
  }
  const vwma12 = calculateVWMA(candles, 12);
  const vwma26 = calculateVWMA(candles, 26);
  const vwmacd = closes.map((_, i) =>
    vwma12[i] !== null && vwma26[i] !== null ? vwma12[i] - vwma26[i] : null
  );
  const cmf = new Array(n).fill(null);
  {
    let mfv = 0;
    let vsum = 0;
    for (let i = 0; i < n; i++) {
      const c = candles[i];
      const rng = c.high - c.low;
      mfv += rng > 0 ? (((c.close - c.low) - (c.high - c.close)) / rng) * vols[i] : 0;
      vsum += vols[i];
      if (i >= 21) {
        const p = candles[i - 21];
        const prng = p.high - p.low;
        mfv -= prng > 0 ? (((p.close - p.low) - (p.high - p.close)) / prng) * vols[i - 21] : 0;
        vsum -= vols[i - 21];
      }
      if (i >= 20 && vsum > 0) cmf[i] = mfv / vsum;
    }
  }
  const mfi = new Array(n).fill(null);
  {
    const pos = new Array(n).fill(0);
    const neg = new Array(n).fill(0);
    for (let i = 1; i < n; i++) {
      const f = tp[i] * vols[i];
      if (tp[i] > tp[i - 1]) pos[i] = f;
      else if (tp[i] < tp[i - 1]) neg[i] = f;
    }
    let ps = 0;
    let ns = 0;
    for (let i = 0; i < n; i++) {
      ps += pos[i];
      ns += neg[i];
      if (i >= 14) {
        ps -= pos[i - 14];
        ns -= neg[i - 14];
        mfi[i] = ns === 0 ? 100 : 100 - 100 / (1 + ps / ns);
      }
    }
  }

  const names = ['MACD', 'Hist', 'RSI', 'Stoch', 'CCI', 'MOM', 'OBV', 'VWMACD', 'CMF', 'MFI'];
  const series = [macd, hist, rsi, stoch, cci, mom, obv, vwmacd, cmf, mfi];
  const colors = ['#facc15', '#60a5fa', '#22c55e', '#ef5350']; // poz reg, neg reg, poz hidden, neg hidden

  // Pivotlar (kapanış bazlı, sol/sağ 5 bar)
  const pivH = [];
  const pivL = [];
  for (let i = prd; i < n - prd; i++) {
    let isH = true;
    let isL = true;
    for (let j = i - prd; j <= i + prd; j++) {
      if (j === i) continue;
      if (closes[j] >= closes[i]) isH = false;
      if (closes[j] <= closes[i]) isL = false;
    }
    if (isH) pivH.push({ bar: i, val: closes[i], confirm: i + prd });
    if (isL) pivL.push({ bar: i, val: closes[i], confirm: i + prd });
  }

  const findLen = (b, sp, src, cond, positive, pivots) => {
    if (src[b] === null || src[sp] === null) return 0;
    const prsc = closes;
    let count = 0;
    for (let p = pivots.length - 1; p >= 0 && count < maxpp; p--) {
      const pv = pivots[p];
      if (pv.confirm > b) continue;
      count++;
      const len = b - pv.bar;
      if (len > maxbars) break;
      if (len <= 5) continue;
      const pivSrc = src[pv.bar];
      const ok =
        positive
          ? cond === 1
            ? src[sp] > pivSrc && prsc[sp] < pv.val
            : src[sp] < pivSrc && prsc[sp] > pv.val
          : cond === 1
            ? src[sp] < pivSrc && prsc[sp] > pv.val
            : src[sp] > pivSrc && prsc[sp] < pv.val;
      if (!ok) continue;
      const slope1 = (src[sp] - pivSrc) / (len - sp);
      const slope2 = (closes[sp] - pv.val) / (len - sp);
      let vl1 = src[sp] - slope1;
      let vl2 = closes[sp] - slope2;
      let arrived = true;
      for (let idx = sp - 1; idx > b - len + 0; idx--) {
        const s = src[idx];
        if (s === null) {
          arrived = false;
          break;
        }
        if (positive) {
          if (s < vl1 || closes[idx] < vl2) {
            arrived = false;
            break;
          }
        } else if (s > vl1 || closes[idx] > vl2) {
          arrived = false;
          break;
        }
        vl1 -= slope1;
        vl2 -= slope2;
      }
      if (arrived) return len;
    }
    return 0;
  };

  const lines = [];
  const labels = [];
  const startB = Math.max(35, n - 220);
  for (let b = startB; b < n; b++) {
    const sp = b - 1;
    const upTrigger = src => src !== null && src[sp] !== null && (src[b] > src[sp] || closes[b] > closes[sp]);
    const dnTrigger = src => src !== null && src[sp] !== null && (src[b] < src[sp] || closes[b] < closes[sp]);
    const divs = [];
    for (let x = 0; x < series.length; x++) {
      const src = series[x];
      const d = [0, 0, 0, 0];
      if (upTrigger(src)) {
        d[0] = findLen(b, sp, src, 1, true, pivL);
        d[2] = findLen(b, sp, src, 2, true, pivL);
      }
      if (dnTrigger(src)) {
        d[1] = findLen(b, sp, src, 1, false, pivH);
        d[3] = findLen(b, sp, src, 2, false, pivH);
      }
      divs.push(d);
    }
    const total = divs.reduce((acc, d) => acc + d.filter(v => v > 0).length, 0);
    if (total < 1) continue;

    // Alt taraf (pozitif: 0, 2) ve üst taraf (negatif: 1, 3)
    for (const side of [0, 1]) {
      const sideTypes = side === 0 ? [0, 2] : [1, 3];
      const distances = [];
      const sideNames = [];
      let sideCount = 0;
      let lineColor = colors[sideTypes[0]];
      let lineType = sideTypes[0];
      for (let x = 0; x < series.length; x++) {
        for (const y of sideTypes) {
          const len = divs[x][y];
          if (len > 0) {
            sideCount++;
            sideNames.push(names[x]);
            lineColor = colors[y];
            lineType = y;
            if (!distances.includes(len)) distances.push(len);
          }
        }
      }
      if (sideCount === 0) continue;
      for (const len of distances) {
        const from = b - len;
        lines.push({
          time1: candles[from].time,
          price1: side === 0 ? lows[from] : highs[from],
          time2: candles[sp].time,
          price2: side === 0 ? lows[sp] : highs[sp],
          color: lineColor,
          dashed: lineType >= 2,
        });
      }
      const uniqueNames = [...new Set(sideNames)];
      labels.push({
        time: candles[b].time,
        position: side === 0 ? 'belowBar' : 'aboveBar',
        shape: side === 0 ? 'arrowUp' : 'arrowDown',
        color: lineColor,
        text: `Divergence V4: ${uniqueNames.join(', ')} (${sideCount})`,
      });
    }
  }

  return {
    lines: lines.slice(-150),
    labels: labels.slice(-25),
  };
}

export function runQuantitativeAIAnalysis(symbol, interval, candles) {
  if (!candles || candles.length < 35) {
    throw new Error('Analiz için yeterli mum verisi yok.');
  }

  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume || 0);
  const lastIdx = candles.length - 1;
  const prevIdx = lastIdx - 1;
  const price = closes[lastIdx];
  const prevPrice = closes[prevIdx];
  const decimals = price < 10 ? 4 : 2;

  const ema20 = calculateEMA(closes, 20);
  const ema50 = calculateEMA(closes, 50);
  const ema200 = calculateEMA(closes, 200);
  const rsi = calculateRSI(closes, 14);
  const macd = calculateMACD(closes, 12, 26, 9);
  const bb = calculateBollingerBands(closes, 20, 2);
  const atr = calculateATR(candles, 14);
  const stoch = calculateStochastic(candles, 14, 3);
  const volSma = calculateSMA(volumes, 20);
  const stochRsi = calculateStochRSI(closes, 14, 14, 3, 3);
  const adxCalc = calculateADX(candles, 14);
  const ichimoku = calculateIchimoku(candles, 9, 26, 52, 26);
  const vwapArr = calculateVWAP(candles, 20);
  const cmfArr = calculateChaikinMoneyFlow(candles, 20);
  const obvArr = calculateOBV(candles);
  const divergenceV4 = calculateDivergenceV4(candles);
  const psarArr = calculateParabolicSAR(candles, 0.02, 0.2);
  const zScoreArr = calculateZScore(closes, 20);
  const vortexCalc = calculateVortex(candles, 14);
  const linRegCalc = calculateLinearRegressionChannel(candles, 100, 2);
  const aoArr = calculateAwesomeOscillator(candles, 5, 34);
  const aoVal = aoArr[lastIdx] ?? 0;
  const vortexPlusVal = vortexCalc.plus[lastIdx] ?? 1;
  const vortexMinusVal = vortexCalc.minus[lastIdx] ?? 1;
  const superTrendCalc = calculateSuperTrend(candles, 10, 3);
  const zScoreVal = zScoreArr[lastIdx] ?? 0;
  const superTrendVal = superTrendCalc.line[lastIdx] ?? null;
  const superTrendDir = superTrendCalc.dir[lastIdx] ?? 0;

  const psarVal = psarArr[lastIdx] ?? null;
  const cmfVal = cmfArr[lastIdx] ?? 0;
  const obvVal = obvArr[lastIdx] ?? 0;
  const srK = stochRsi.k[lastIdx] ?? 50;
  const srD = stochRsi.d[lastIdx] ?? 50;
  const adxVal = adxCalc.adx[lastIdx] ?? 0;
  const pdi = adxCalc.plusDI[lastIdx] ?? 0;
  const mdi = adxCalc.minusDI[lastIdx] ?? 0;
  const ichTenkan = ichimoku.tenkan[lastIdx] ?? null;
  const ichKijun = ichimoku.kijun[lastIdx] ?? null;
  const ichSpanA = ichimoku.spanA[lastIdx] ?? null;
  const ichSpanB = ichimoku.spanB[lastIdx] ?? null;
  const vwapVal = vwapArr[lastIdx] ?? null;

  const e20 = ema20[lastIdx];
  const e50 = ema50[lastIdx];
  const e200 = ema200[lastIdx];
  const r = rsi[lastIdx] ?? 50;
  const rPrev = rsi[prevIdx] ?? r;
  const m = macd.macdLine[lastIdx] ?? 0;
  const mSig = macd.signalLine[lastIdx] ?? 0;
  const mHist = macd.histogram[lastIdx] ?? 0;
  const mHistPrev = macd.histogram[prevIdx] ?? mHist;
  const bbU = bb.upper[lastIdx] ?? price * 1.04;
  const bbM = bb.middle[lastIdx] ?? price;
  const bbL = bb.lower[lastIdx] ?? price * 0.96;
  const atrVal = atr[lastIdx] ?? price * 0.02;
  const sK = stoch.k[lastIdx] ?? 50;
  const sD = stoch.d[lastIdx] ?? 50;
  const vAvg = volSma[lastIdx] || 1;
  const volRatio = volumes[lastIdx] / (vAvg || 1);

  const signals = [];
  let totalScore = 0; // -100..+100 hedefli ağırlıklı skor
  let maxWeight = 0;

  const pushSignal = (name, valueStr, bias, weight, note) => {
    // bias: -1 (short/bearish) .. +1 (long/bullish)
    totalScore += bias * weight;
    maxWeight += weight;
    signals.push({
      name,
      value: valueStr,
      signal: bias >= 0.25 ? 'LONG' : bias <= -0.25 ? 'SHORT' : 'NÖTR',
      bias: round(bias, 2),
      weight,
      note,
    });
  };

  // 1) EMA Trend Dizilimi (ağırlık: 24)
  if (e20 !== null && e50 !== null) {
    let bias = 0;
    let note = '';
    if (e200 !== null) {
      if (price > e20 && e20 > e50 && e50 > e200) {
        bias = 1;
        note = 'Tam boğa dizilimi (Fiyat > EMA20 > EMA50 > EMA200).';
      } else if (price < e20 && e20 < e50 && e50 < e200) {
        bias = -1;
        note = 'Tam ayı dizilimi (Fiyat < EMA20 < EMA50 < EMA200).';
      } else if (e20 > e50 && price > e50) {
        bias = 0.55;
        note = 'Orta vadeli trend yukarı, EMA20 EMA50 üzerinde.';
      } else if (e20 < e50 && price < e50) {
        bias = -0.55;
        note = 'Orta vadeli trend aşağı, EMA20 EMA50 altında.';
      } else {
        bias = price > e200 ? 0.15 : -0.15;
        note = 'EMA ortalamaları karışık; yatay/geçiş bölgesi.';
      }
    } else {
      bias = price > e20 && e20 > e50 ? 0.8 : price < e20 && e20 < e50 ? -0.8 : price > e20 ? 0.3 : -0.3;
      note =
        bias > 0
          ? 'Fiyat kısa/orta vadeli hareketli ortalamaların üzerinde.'
          : 'Fiyat kısa/orta vadeli hareketli ortalamaların altında.';
    }
    pushSignal('EMA Trend (20/50/200)', `${round(e20, decimals)} / ${round(e50, decimals)}`, bias, 24, note);
  }

  // 2) RSI (14) (ağırlık: 18)
  {
    let bias = 0;
    let note = '';
    if (r < 30) {
      bias = 0.85;
      note = `Aşırı satım bölgesi (${round(r, 1)}). Tepki yükselişi olasılığı yüksek.`;
    } else if (r > 70) {
      bias = -0.8;
      note = `Aşırı alım bölgesi (${round(r, 1)}). Kâr satışı / düzeltme riski var.`;
    } else if (r >= 52 && r <= 68 && r >= rPrev) {
      bias = 0.6;
      note = `Pozitif momentum (${round(r, 1)}) güçleniyor.`;
    } else if (r >= 32 && r <= 48 && r <= rPrev) {
      bias = -0.6;
      note = `Negatif momentum (${round(r, 1)}) baskı oluşturuyor.`;
    } else {
      bias = (r - 50) / 40;
      note = `Nötr momentum bölgesi (${round(r, 1)}).`;
    }
    pushSignal('RSI (14)', `${round(r, 1)}`, bias, 18, note);
  }

  // 3) MACD (12/26/9) (ağırlık: 20)
  {
    let bias = 0;
    let note = '';
    const crossUp = mHist > 0 && mHistPrev <= 0;
    const crossDown = mHist < 0 && mHistPrev >= 0;
    if (crossUp) {
      bias = 1;
      note = 'Yeni Boğa kesişimi (MACD sinyal çizgisini yukarı kırdı).';
    } else if (crossDown) {
      bias = -1;
      note = 'Yeni Ayı kesişimi (MACD sinyal çizgisini aşağı kırdı).';
    } else if (mHist > 0 && mHist >= mHistPrev) {
      bias = 0.7;
      note = 'Pozitif histogram genişliyor; alıcı gücü artıyor.';
    } else if (mHist < 0 && mHist <= mHistPrev) {
      bias = -0.7;
      note = 'Negatif histogram derinleşiyor; satıcı baskısı sürüyor.';
    } else if (mHist > 0) {
      bias = 0.25;
      note = 'MACD pozitif ancak ivme yavaşlıyor.';
    } else {
      bias = -0.25;
      note = 'MACD negatif ancak düşüş ivmesi azalıyor.';
    }
    pushSignal('MACD (12/26/9)', `${round(m, 3)} / Sig ${round(mSig, 3)}`, bias, 20, note);
  }

  // 4) Bollinger Bands (%B) (ağırlık: 14)
  {
    const width = bbU - bbL || 1;
    const pctB = (price - bbL) / width;
    const bandWidthPct = (width / bbM) * 100;
    let bias = 0;
    let note = '';
    if (pctB <= 0.1) {
      bias = 0.75;
      note = `Fiyat alt banda çok yakın (%B: ${round(pctB * 100, 0)}%). Ortalamaya dönüş fırsatı.`;
    } else if (pctB >= 0.92) {
      bias = -0.65;
      note = `Fiyat üst bantta (%B: ${round(pctB * 100, 0)}%). Kısa vadeli geri çekilme riski.`;
    } else if (pctB > 0.55) {
      bias = 0.35;
      note = `Orta bandın üzerinde (${round(pctB * 100, 0)}%). Alıcılar kontrolü elinde tutuyor.`;
    } else if (pctB < 0.45) {
      bias = -0.35;
      note = `Orta bandın altında (${round(pctB * 100, 0)}%). Satıcılı seyir.`;
    } else {
      bias = 0;
      note = `Orta bant çevresinde denge (%B: ${round(pctB * 100, 0)}%).`;
    }
    if (bandWidthPct < 4) {
      note += ' (Bant sıkışması: sert kırılım yakın olabilir.)';
    }
    pushSignal('Bollinger %B', `${round(pctB * 100, 1)}%`, bias, 14, note);
  }

  // 5) Stochastic Oscillator (14/3) (ağırlık: 12)
  {
    let bias = 0;
    let note = '';
    if (sK < 20 && sK > sD) {
      bias = 0.85;
      note = `Aşırı satımdan yukarı kesişim (%K: ${round(sK, 1)} > %D: ${round(sD, 1)}).`;
    } else if (sK > 80 && sK < sD) {
      bias = -0.85;
      note = `Aşırı alımdan aşağı kesişim (%K: ${round(sK, 1)} < %D: ${round(sD, 1)}).`;
    } else if (sK > sD) {
      bias = sK < 65 ? 0.4 : 0.1;
      note = `Kısa vadeli momentum yukarı (%K ${round(sK, 1)} / %D ${round(sD, 1)}).`;
    } else {
      bias = sK > 35 ? -0.4 : -0.1;
      note = `Kısa vadeli momentum aşağı (%K ${round(sK, 1)} / %D ${round(sD, 1)}).`;
    }
    pushSignal('Stochastic (14/3)', `${round(sK, 1)} / ${round(sD, 1)}`, bias, 12, note);
  }

  // 6) Hacim Onayı (ağırlık: 12)
  {
    const candleUp = price >= prevPrice;
    let bias = 0;
    let note = '';
    if (volRatio >= 1.35) {
      bias = candleUp ? 0.85 : -0.85;
      note = candleUp
        ? `Yüksek hacimli (${round(volRatio, 2)}x) yukarı hareket — güçlü alım onayı.`
        : `Yüksek hacimli (${round(volRatio, 2)}x) satış baskısı — güçlü dağıtım.`;
    } else if (volRatio >= 0.85) {
      bias = candleUp ? 0.25 : -0.25;
      note = `Normal hacim (${round(volRatio, 2)}x). Mevcut yön destekleniyor.`;
    } else {
      bias = 0;
      note = `Düşük hacim (${round(volRatio, 2)}x). Kırılımlara karşı temkinli olunmalı.`;
    }
    pushSignal('Hacim / 20 Ort.', `${round(volRatio, 2)}x`, bias, 12, note);
  }

  // 7) ADX / DMI (14) (ağırlık: 12)
  {
    let bias = 0;
    let note = '';
    const diDiff = pdi - mdi;
    const trendStrength = adxVal >= 25 ? 'güçlü' : adxVal >= 20 ? 'ölçülü' : 'zayıf';
    if (adxVal < 18) {
      bias = 0;
      note = `ADX ${round(adxVal, 1)}: trend zayıf / yatay piyasa, yön sinyali düşük güvenilirlikte.`;
    } else {
      bias = Math.max(-1, Math.min(1, diDiff / 20)) * (adxVal >= 25 ? 1 : 0.65);
      note = `ADX ${round(adxVal, 1)} (${trendStrength} trend). +DI ${round(pdi, 1)} / -DI ${round(mdi, 1)} — ${diDiff >= 0 ? 'alıcılar' : 'satıcılar'} baskın.`;
    }
    pushSignal('ADX / DMI (14)', `${round(adxVal, 1)} · +DI ${round(pdi, 1)} / -DI ${round(mdi, 1)}`, bias, 12, note);
  }

  // 8) Stochastic RSI (14/14/3/3) (ağırlık: 10)
  {
    let bias = 0;
    let note = '';
    if (srK < 20 && srK > srD) {
      bias = 0.85;
      note = `Stoch RSI aşırı satımdan yukarı dönüyor (%K ${round(srK, 1)} > %D ${round(srD, 1)}).`;
    } else if (srK > 80 && srK < srD) {
      bias = -0.85;
      note = `Stoch RSI aşırı alımdan aşağı dönüyor (%K ${round(srK, 1)} < %D ${round(srD, 1)}).`;
    } else if (srK > srD) {
      bias = srK < 60 ? 0.4 : 0.15;
      note = `Stoch RSI momentumu yukarı (%K ${round(srK, 1)} / %D ${round(srD, 1)}).`;
    } else {
      bias = srK > 40 ? -0.4 : -0.15;
      note = `Stoch RSI momentumu aşağı (%K ${round(srK, 1)} / %D ${round(srD, 1)}).`;
    }
    pushSignal('Stoch RSI (14/14)', `${round(srK, 1)} / ${round(srD, 1)}`, bias, 10, note);
  }

  // 9) Ichimoku Kumo (9/26/52) (ağırlık: 12)
  if (ichTenkan !== null && ichKijun !== null) {
    let bias = 0;
    let note = '';
    const cloudTop = ichSpanA !== null && ichSpanB !== null ? Math.max(ichSpanA, ichSpanB) : null;
    const cloudBottom = ichSpanA !== null && ichSpanB !== null ? Math.min(ichSpanA, ichSpanB) : null;
    const tkCross = tenkanCrossUp(ichimoku.tenkan, ichimoku.kijun, lastIdx);
    if (cloudTop !== null && price > cloudTop) {
      bias = 0.85;
      note = `Fiyat Ichimoku bulutunun üzerinde (${round(cloudBottom, decimals)} - ${round(cloudTop, decimals)}). Boğa yapısı.`;
    } else if (cloudBottom !== null && price < cloudBottom) {
      bias = -0.85;
      note = `Fiyat Ichimoku bulutunun altında (${round(cloudBottom, decimals)} - ${round(cloudTop, decimals)}). Ayı yapısı.`;
    } else {
      bias = 0;
      note = 'Fiyat Ichimoku bulutu içinde; kararsız bölge.';
    }
    if (tkCross > 0) bias = Math.min(1, bias + 0.3);
    if (tkCross < 0) bias = Math.max(-1, bias - 0.3);
    note += ` Tenkan ${round(ichTenkan, decimals)} / Kijun ${round(ichKijun, decimals)}.`;
    pushSignal('Ichimoku (9/26/52)', `Tenkan ${round(ichTenkan, decimals)}`, bias, 12, note);
  }

  // 10) Chaikin Para Akışı (CMF 20) (ağırlık: 10)
  {
    const bias = Math.max(-1, Math.min(1, cmfVal / 0.25));
    pushSignal(
      'Chaikin Para Akışı (CMF 20)',
      `${round(cmfVal, 3)}`,
      bias,
      10,
      cmfVal >= 0.05
        ? 'Para girişi var; alıcılar hacimli alımlarla piyasayı yukarı taşıyor.'
        : cmfVal <= -0.05
          ? 'Para çıkışı var; satıcılar hacimli satışlarla fiyatı aşağı bastırıyor.'
          : 'Para akışı dengede; belirgin alıcı/satıcı üstünlüğü yok.'
    );
  }

  // 11) Parabolic SAR (0.02/0.2) (ağırlık: 10)
  if (psarVal !== null) {
    const above = price > psarVal;
    pushSignal(
      'Parabolic SAR',
      `$${round(psarVal, decimals)}`,
      above ? 0.8 : -0.8,
      10,
      above
        ? 'SAR noktaları fiyatın altında; yükseliş trendi aktif.'
        : 'SAR noktaları fiyatın üzerinde; düşüş trendi aktif.'
    );
  }

  // 12) SuperTrend (10/3) (ağırlık: 10)
  if (superTrendVal !== null) {
    pushSignal(
      'SuperTrend (10/3)',
      `$${round(superTrendVal, decimals)}`,
      superTrendDir >= 0 ? 0.85 : -0.85,
      10,
      superTrendDir >= 0
        ? 'SuperTrend yeşil; trend yukarı yönlü, destek seviyesi takip ediliyor.'
        : 'SuperTrend kırmızı; trend aşağı yönlü, direnç seviyesi takip ediliyor.'
    );
  }

  // 13) VWAP (20) (ağırlık: 8)
  if (vwapVal !== null) {
    const rel = ((price - vwapVal) / vwapVal) * 100;
    const bias = Math.max(-1, Math.min(1, rel / 2));
    pushSignal(
      'VWAP (20)',
      `$${round(vwapVal, decimals)} (${rel >= 0 ? '+' : ''}${round(rel, 2)}%)`,
      bias,
      8,
      rel >= 0
        ? 'Fiyat hacim ağırlıklı ortalamanın üzerinde; alıcılar maliyet avantajına sahip.'
        : 'Fiyat hacim ağırlıklı ortalamanın altında; satıcı baskısı.'
    );
  }

  const normalizedScore = maxWeight > 0 ? (totalScore / maxWeight) * 100 : 0;
  const score = round(normalizedScore, 1);

  let direction = 'NÖTR';
  if (score >= 16) direction = 'LONG';
  else if (score <= -16) direction = 'SHORT';

  // Güven skoru (40..94 arası gerçekçi kalibrasyon)
  const rawConfidence = Math.abs(score);
  const bullishCount = signals.filter((s) => s.signal === 'LONG').length;
  const bearishCount = signals.filter((s) => s.signal === 'SHORT').length;
  const neutralCount = signals.filter((s) => s.signal === 'NÖTR').length;
  const agreementBonus = Math.max(bullishCount, bearishCount) >= 5 ? 8 : Math.max(bullishCount, bearishCount) >= 4 ? 4 : 0;
  const confidence = Math.min(
    94,
    Math.max(42, Math.round(42 + rawConfidence * 0.62 + agreementBonus))
  );

  // Piyasa Rejimi
  const atrPct = (atrVal / price) * 100;
  let regime = 'Yatay / Konsolidasyon';
  if (Math.abs(score) >= 45 && atrPct >= 1.2) regime = direction === 'LONG' ? 'Güçlü Yükseliş Trendi' : 'Güçlü Düşüş Trendi';
  else if (Math.abs(score) >= 22) regime = direction === 'LONG' ? 'Ilımlı Yükseliş Trendi' : 'Ilımlı Düşüş Trendi';
  else if (atrPct >= 3.2) regime = 'Yüksek Volatilite';

  // ATR bazlı giriş / SL / TP seviyeleri
  const entry = round(price, decimals);
  let stopLoss;
  let tp1;
  let tp2;
  let tp3;

  if (direction === 'SHORT') {
    stopLoss = round(price + atrVal * 1.5, decimals);
    tp1 = round(price - atrVal * 1.8, decimals);
    tp2 = round(price - atrVal * 3.0, decimals);
    tp3 = round(price - atrVal * 4.2, decimals);
  } else {
    // LONG ve NÖTR için varsayılan referans plan (NÖTR'de UI "Bekle" uyarısı gösterir)
    stopLoss = round(price - atrVal * 1.5, decimals);
    tp1 = round(price + atrVal * 1.8, decimals);
    tp2 = round(price + atrVal * 3.0, decimals);
    tp3 = round(price + atrVal * 4.2, decimals);
  }

  const risk = Math.abs(entry - stopLoss);
  const reward = Math.abs(tp2 - entry);
  const riskReward = risk > 0 ? round(reward / risk, 2) : 2.0;

  const sr = calculateSupportResistance(candles);
  const fibonacci = calculateAutoFibonacci(candles, 120, decimals);
  // Tahtacı her zaman yıllık günlük mumlarla hesaplanır; diğer periyotlarda route katmanı günlük veriyi ayrıca geçirir.
  const tahtaci = interval === '1d' ? calculateTahtaciAccumulation(candles, { lookbackDays: 1825 }) : null;

  // Özet Türkçe AI Yorumu
  const actionLabel =
    direction === 'LONG'
      ? 'ALIM (LONG) eğilimli'
      : direction === 'SHORT'
        ? 'SATIŞ (SHORT) eğilimli'
        : 'BEKLE / NÖTR';

  const summary = `${symbol} (${interval}) için AI çok-faktörlü teknik modeli %${confidence} güven ile ${actionLabel} sinyal üretiyor (Skor: ${score > 0 ? '+' : ''}${score}/100). Piyasa rejimi "${regime}" olarak sınıflandırıldı. ${bullishCount} gösterge LONG, ${bearishCount} gösterge SHORT ve ${neutralCount} gösterge NÖTR bölgede.`;

  const reasoning = [
    `Trend & Yapı: ${signals[0]?.note ?? 'Trend verisi sınırlı.'}`,
    `Momentum: RSI ${round(r, 1)} seviyesinde; MACD histogramı ${mHist >= 0 ? 'pozitif' : 'negatif'} (${round(mHist, 3)}).`,
    `Volatilite & Risk: ATR(14) = $${round(atrVal, decimals)} (fiyatın %${round(atrPct, 2)}'si). Önerilen Risk/Ödül oranı 1:${riskReward}.`,
    `Hacim: Son mum hacmi 20 periyot ortalamasının ${round(volRatio, 2)} katı.`,
  ];

  // Yaklaşık geçmiş AL/SAT markerları (EMA20/EMA50 kesişimi — görsel bağlam için)
  const markers = [];
  for (let i = Math.max(1, candles.length - 140); i < candles.length; i++) {
    if (
      ema20[i] !== null &&
      ema50[i] !== null &&
      ema20[i - 1] !== null &&
      ema50[i - 1] !== null
    ) {
      if (ema20[i] > ema50[i] && ema20[i - 1] <= ema50[i - 1]) {
        markers.push({
          time: candles[i].time,
          position: 'belowBar',
          color: '#26a69a',
          shape: 'arrowUp',
          text: 'LONG',
        });
      } else if (ema20[i] < ema50[i] && ema20[i - 1] >= ema50[i - 1]) {
        markers.push({
          time: candles[i].time,
          position: 'aboveBar',
          color: '#ef5350',
          shape: 'arrowDown',
          text: 'SHORT',
        });
      }
    }
  }

  // Engulf Bull/Bear (Boğa/Ayı yutan mum) tespiti
  const elliott = calculateElliottWaves(
    candles,
    Math.min(0.12, Math.max(0.04, atrPct * 0.02)),
    decimals
  );

  const engulfMarkers = [];
  for (let i = Math.max(1, candles.length - 180); i < candles.length; i++) {
    const prevC = candles[i - 1];
    const cur = candles[i];
    const prevBody = Math.abs(prevC.close - prevC.open);
    const curBody = Math.abs(cur.close - cur.open);
    if (curBody < prevBody || prevBody === 0) continue;
    const prevBear = prevC.close < prevC.open;
    const prevBull = prevC.close > prevC.open;
    const curBull = cur.close > cur.open;
    const curBear = cur.close < cur.open;
    // Boğa yutması: düşüş mumunu takip eden, gövdesi onu tamamen yutan yükseliş mumu
    if (prevBear && curBull && cur.open <= prevC.close && cur.close >= prevC.open) {
      engulfMarkers.push({
        time: cur.time,
        position: 'belowBar',
        color: '#26a69a',
        shape: 'arrowUp',
        text: 'BULL ENGULF',
      });
    } else if (prevBull && curBear && cur.open >= prevC.close && cur.close <= prevC.open) {
      engulfMarkers.push({
        time: cur.time,
        position: 'aboveBar',
        color: '#ef5350',
        shape: 'arrowDown',
        text: 'BEAR ENGULF',
      });
    }
  }

  return {
    symbol,
    interval,
    direction,
    confidence,
    score,
    regime,
    price: entry,
    atr: round(atrVal, decimals),
    atrPct: round(atrPct, 2),
    rsi: round(r, 1),
    macd: {
      line: round(m, 3),
      signal: round(mSig, 3),
      histogram: round(mHist, 3),
    },
    adx: {
      value: round(adxVal, 1),
      plusDI: round(pdi, 1),
      minusDI: round(mdi, 1),
    },
    stochRsi: {
      k: round(srK, 1),
      d: round(srD, 1),
    },
    ichimoku: {
      tenkan: ichTenkan !== null ? round(ichTenkan, decimals) : null,
      kijun: ichKijun !== null ? round(ichKijun, decimals) : null,
      spanA: ichSpanA !== null ? round(ichSpanA, decimals) : null,
      spanB: ichSpanB !== null ? round(ichSpanB, decimals) : null,
    },
    vwap: vwapVal !== null ? round(vwapVal, decimals) : null,
    cmf: round(cmfVal, 4),
    obv: Math.round(obvVal),
    psar: psarVal !== null ? round(psarVal, decimals) : null,
    zScore: round(zScoreVal, 2),
    vortex: {
      plus: round(vortexPlusVal, 2),
      minus: round(vortexMinusVal, 2),
    },
    awesomeOscillator: round(aoVal, 4),
    linreg: {
      slope: round(linRegCalc.slope, 4),
      changePct: round(linRegCalc.totalSlopePct ?? 0, 2),
      trend: linRegCalc.trend,
    },
    superTrend: superTrendVal !== null ? round(superTrendVal, decimals) : null,
    superTrendDir: superTrendDir >= 0 ? 'up' : 'down',
    counts: {
      bullish: bullishCount,
      bearish: bearishCount,
      neutral: neutralCount,
    },
    plan: {
      entry,
      stopLoss,
      tp1,
      tp2,
      tp3,
      riskReward,
      stopPct: round((Math.abs(entry - stopLoss) / entry) * 100, 2),
      tp1Pct: round((Math.abs(tp1 - entry) / entry) * 100, 2),
      tp2Pct: round((Math.abs(tp2 - entry) / entry) * 100, 2),
      tp3Pct: round((Math.abs(tp3 - entry) / entry) * 100, 2),
    },
    supports: sr.supports,
    resistances: sr.resistances,
    fibonacci,
    tahtaci,
    signals,
    summary,
    reasoning,
    disclaimer:
      'Bu analiz algoritmik teknik göstergelere dayalı bilgilendirme amaçlı bir tahmindir; yatırım tavsiyesi değildir.',
    indicators: {
      ema20: toLinePoints(candles, ema20, decimals),
      ema50: toLinePoints(candles, ema50, decimals),
      ema200: toLinePoints(candles, ema200, decimals),
      bbUpper: toLinePoints(candles, bb.upper, decimals),
      bbMiddle: toLinePoints(candles, bb.middle, decimals),
      bbLower: toLinePoints(candles, bb.lower, decimals),
      rsi: toLinePoints(candles, rsi, 2),
      macdLine: toLinePoints(candles, macd.macdLine, 4),
      macdSignal: toLinePoints(candles, macd.signalLine, 4),
      macdHist: candles
        .map((c, i) =>
          macd.histogram[i] !== null
            ? {
                time: c.time,
                value: round(macd.histogram[i], 4),
                color: macd.histogram[i] >= 0 ? 'rgba(38,166,154,0.85)' : 'rgba(239,83,80,0.85)',
              }
            : null
        )
        .filter(Boolean),
      stochRsiK: toLinePoints(candles, stochRsi.k, 2),
      stochRsiD: toLinePoints(candles, stochRsi.d, 2),
      stochK: toLinePoints(candles, stoch.k, 2),
      stochD: toLinePoints(candles, stoch.d, 2),
      cmf: toLinePoints(candles, cmfArr, 4),
      obv: toLinePoints(candles, obvArr, 0),
      // Net Hacim: yükselen mumlarda +hacim, düşen mumlarda -hacim
      netVolume: candles.map((c) => {
        const up = c.close >= c.open;
        const v = c.volume || 0;
        return {
          time: c.time,
          value: up ? v : -v,
          color: up ? 'rgba(38,166,154,0.75)' : 'rgba(239,83,80,0.75)',
        };
      }),
      adx: toLinePoints(candles, adxCalc.adx, 2),
      vwap: toLinePoints(candles, vwapArr, decimals),
      ichimokuTenkan: toLinePoints(candles, ichimoku.tenkan, decimals),
      ichimokuKijun: toLinePoints(candles, ichimoku.kijun, decimals),
      ichimokuSpanA: shiftIchimokuPoints(candles, ichimoku.spanA, 26, decimals),
      ichimokuSpanB: shiftIchimokuPoints(candles, ichimoku.spanB, 26, decimals),
      psar: toLinePoints(candles, psarArr, decimals),
      elliottLine: elliott.linePoints,
      atr: toLinePoints(candles, atr, decimals),
      zscore: toLinePoints(candles, zScoreArr, 2),
      vortexPlus: toLinePoints(candles, vortexCalc.plus, 2),
      vortexMinus: toLinePoints(candles, vortexCalc.minus, 2),
      linregCenter: toLinePoints(candles, linRegCalc.center, decimals),
      linregUpper: toLinePoints(candles, linRegCalc.upper, decimals),
      linregLower: toLinePoints(candles, linRegCalc.lower, decimals),
      awesomeOscillator: candles
        .map((c, i) => {
          if (aoArr[i] === null) return null;
          const prevVal = i > 0 && aoArr[i - 1] !== null ? aoArr[i - 1] : aoArr[i];
          return {
            time: c.time,
            value: round(aoArr[i], 4),
            color: aoArr[i] >= prevVal ? 'rgba(38,166,154,0.85)' : 'rgba(239,83,80,0.85)',
          };
        })
        .filter(Boolean),
      supertrendUp: candles
        .map((c, i) =>
          superTrendCalc.line[i] !== null && superTrendCalc.dir[i] === 1
            ? { time: c.time, value: round(superTrendCalc.line[i], decimals) }
            : null
        )
        .filter(Boolean),
      supertrendDown: candles
        .map((c, i) =>
          superTrendCalc.line[i] !== null && superTrendCalc.dir[i] === -1
            ? { time: c.time, value: round(superTrendCalc.line[i], decimals) }
            : null
        )
        .filter(Boolean),
    },
    divergenceV4,
    markers,
    engulfMarkers,
    elliottMarkers: elliott.markers,
    generatedAt: new Date().toISOString(),
  };
}

function calculateVWMA(candles, period) {
  const len = candles.length;
  const out = new Array(len).fill(null);
  let pvSum = 0;
  let vSum = 0;
  for (let i = 0; i < len; i++) {
    const vol = candles[i].volume || 0;
    pvSum += candles[i].close * vol;
    vSum += vol;
    if (i >= period) {
      const oldVol = candles[i - period].volume || 0;
      pvSum -= candles[i - period].close * oldVol;
      vSum -= oldVol;
    }
    if (i >= period - 1 && vSum > 0) out[i] = pvSum / vSum;
  }
  return out;
}

/**
 * BIST 100 EMA Pro v2 - Erken Satış Önleyici (PhillipCapital) taraması.
 * tatrama.txt içindeki Pine Script v5 kurallarının birebir JS karşılığıdır:
 * EMA 9/21/50, VWMA 20, RVol (hacim ortalaması), başabaş kilidi, iz süren stop
 * ve EMA 21 < EMA 50 çıkışı ile son mumdaki AL / SAT / STOP durumunu döndürür.
 */
export function analyzeEmaProV2(candles, options = {}) {
  const opts = {
    fastLen: 9,
    midLen: 21,
    trendLen: 50,
    useTrendFilt: true,
    exitMode: 'EMA 21 < EMA 50',
    minHoldBars: 8,
    useVolFilter: true,
    volLen: 20,
    minVolRatio: 0.8,
    useVwmaFilter: true,
    vwmaLen: 20,
    initSlPct: 4.0,
    beTrigPct: 3.0,
    beOffsetPct: 0.3,
    trailTrigPct: 4.5,
    trailStepPct: 2.8,
    instantStop: true,
    confirmBar: true,
    ...options,
  };
  if (!Array.isArray(candles) || candles.length < opts.trendLen + 5) return null;

  const n = candles.length;
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume || 0);
  const emaFast = calculateEMA(closes, opts.fastLen);
  const emaMid = calculateEMA(closes, opts.midLen);
  const emaSlow = calculateEMA(closes, opts.trendLen);
  const volSma = calculateSMA(volumes, opts.volLen);
  const vwmaArr = calculateVWMA(candles, opts.vwmaLen);

  let inPos = false;
  let entryPrice = null;
  let highestHigh = null;
  let stopPrice = null;
  let entryBar = null;
  let lastSignal = null;
  let lastBarSignal = null;

  const resetPosition = () => {
    inPos = false;
    entryPrice = null;
    highestHigh = null;
    stopPrice = null;
    entryBar = null;
  };

  for (let i = 0; i < n; i++) {
    const c = candles[i];
    const fast = emaFast[i];
    const mid = emaMid[i];
    const slow = emaSlow[i];
    if (fast === null || mid === null || slow === null) continue;

    let buySignal = false;
    let sellSignal = false;
    let stopSignal = false;

    // 1) Anlık stop kontrolü ve iz süren stop güncellemesi
    if (inPos && entryPrice !== null) {
      if (opts.instantStop && i > entryBar && stopPrice !== null && c.low <= stopPrice) {
        stopSignal = true;
        resetPosition();
      } else {
        highestHigh = Math.max(highestHigh === null ? c.high : highestHigh, c.high);
        const gainPct = ((highestHigh - entryPrice) / entryPrice) * 100;
        if (gainPct >= opts.beTrigPct) {
          const bePrice = entryPrice * (1 + opts.beOffsetPct / 100);
          stopPrice = stopPrice === null ? bePrice : Math.max(stopPrice, bePrice);
        }
        if (gainPct >= opts.trailTrigPct) {
          const candTrail = highestHigh * (1 - opts.trailStepPct / 100);
          stopPrice = stopPrice === null ? candTrail : Math.max(stopPrice, candTrail);
        }
      }
    }

    // 2) Kapanış onaylı AL ve normal EMA çıkışı
    if (inPos && !stopSignal) {
      const barsHeld = i - entryBar;
      const holdDone = barsHeld >= opts.minHoldBars;
      const prevMid = i > 0 ? emaMid[i - 1] : null;
      const prevSlow = i > 0 ? emaSlow[i - 1] : null;
      const slowDn = prevMid !== null && prevSlow !== null && mid < slow && prevMid >= prevSlow;
      const below50 = c.close < slow;
      const condExit =
        opts.exitMode === 'EMA 21 < EMA 50'
          ? slowDn
          : opts.exitMode === 'Fiyat < EMA 50'
            ? below50
            : false;
      const emaExit = holdDone && condExit;
      const closeSl = !opts.instantStop && stopPrice !== null && c.close <= stopPrice;
      if (closeSl) {
        stopSignal = true;
        resetPosition();
      } else if (emaExit) {
        sellSignal = true;
        resetPosition();
      }
    } else if (!inPos && !stopSignal) {
      const prevFast = i > 0 ? emaFast[i - 1] : null;
      const prevMid = i > 0 ? emaMid[i - 1] : null;
      const prevSlow = i > 0 ? emaSlow[i - 1] : null;
      const prevClose = i > 0 ? closes[i - 1] : null;
      const crossUp =
        fast > mid &&
        ((prevFast !== null && prevMid !== null && fast > mid && prevFast <= prevMid) ||
          (prevSlow !== null && prevClose !== null && c.close > slow && prevClose <= prevSlow));
      const volVal = volumes[i];
      const vSma = volSma[i];
      const volRatio = volVal > 0 && vSma !== null && vSma > 0 ? volVal / vSma : 1.0;
      const volOk = opts.useVolFilter ? volRatio >= opts.minVolRatio : true;
      const vwmaVal = vwmaArr[i];
      const vwmaOk = opts.useVwmaFilter ? vwmaVal !== null && c.close >= vwmaVal : true;
      const trendOk = opts.useTrendFilt ? c.close >= slow : true;
      if (crossUp && trendOk && volOk && vwmaOk) {
        buySignal = true;
        inPos = true;
        entryPrice = c.close;
        highestHigh = c.close;
        stopPrice = entryPrice * (1 - opts.initSlPct / 100);
        entryBar = i;
      }
    }

    if (buySignal || sellSignal || stopSignal) {
      const type = buySignal ? 'AL' : sellSignal ? 'SAT' : 'STOP';
      lastSignal = { type, index: i, price: c.close, time: c.time };
      lastBarSignal = type;
    } else {
      lastBarSignal = null;
    }
  }

  const lastIdx = n - 1;
  const last = candles[lastIdx];
  const prev = candles[lastIdx - 1] || last;
  if (!last || !Number.isFinite(last.close) || last.close <= 0) return null;

  const price = last.close;
  const decimals = price < 10 ? 4 : 2;
  const changePct = prev.close > 0 ? ((price - prev.close) / prev.close) * 100 : 0;
  const fast = emaFast[lastIdx];
  const mid = emaMid[lastIdx];
  const slow = emaSlow[lastIdx];
  const vSmaLast = volSma[lastIdx];
  const lastVol = volumes[lastIdx];
  const volRatio = lastVol > 0 && vSmaLast !== null && vSmaLast > 0 ? lastVol / vSmaLast : 1.0;
  const vwmaVal = vwmaArr[lastIdx];
  const trendUp = slow !== null ? price >= slow : false;
  const emaBull = fast !== null && mid !== null ? fast > mid : false;
  const volOk = opts.useVolFilter ? volRatio >= opts.minVolRatio : true;
  const vwmaOk = opts.useVwmaFilter ? vwmaVal !== null && price >= vwmaVal : true;
  const status = lastBarSignal || (inPos ? 'POZİSYON' : 'NAKİT');
  const stopPct = inPos && stopPrice !== null && price > 0 ? ((price - stopPrice) / price) * 100 : null;

  return {
    price: round(price, decimals),
    changePct: round(changePct, 2),
    status,
    inPos,
    entryPrice: inPos && entryPrice !== null ? round(entryPrice, decimals) : null,
    stopPrice: inPos && stopPrice !== null ? round(stopPrice, decimals) : null,
    stopPct: stopPct !== null ? round(stopPct, 2) : null,
    highestHigh: inPos && highestHigh !== null ? round(highestHigh, decimals) : null,
    barsHeld: inPos && entryBar !== null ? lastIdx - entryBar : null,
    ema9: fast !== null ? round(fast, decimals) : null,
    ema21: mid !== null ? round(mid, decimals) : null,
    ema50: slow !== null ? round(slow, decimals) : null,
    vwma: vwmaVal !== null ? round(vwmaVal, decimals) : null,
    trendUp,
    emaBull,
    volRatio: round(volRatio, 2),
    volOk,
    vwmaOk,
    lastSignal: lastSignal
      ? {
          type: lastSignal.type,
          barsAgo: lastIdx - lastSignal.index,
          price: round(lastSignal.price, decimals),
          time: lastSignal.time,
        }
      : null,
  };
}

/**
 * Hacim Tarama (Hacim_tarama.txt): SuperTrend yönü YÜKSELİŞ + TL hacim / 20 günlük
 * ortalama TL hacim >= 1.0 koşulunu sağlayan hisseyi döndürür, aksi halde null.
 */
export function analyzeHacimTarama(candles, options = {}) {
  const opts = {
    atrLen: 10,
    mult: 3.0,
    volLen: 20,
    minVolRatio: 1.0,
    rsiLen: 14,
    ...options,
  };
  if (!Array.isArray(candles) || candles.length < opts.volLen + 5) return null;
  const lastIdx = candles.length - 1;
  const last = candles[lastIdx];
  const prev = candles[lastIdx - 1] || last;
  if (!last || !Number.isFinite(last.close) || last.close <= 0) return null;

  const st = calculateSuperTrend(candles, opts.atrLen, opts.mult);
  if (st.dir[lastIdx] !== 1) return null;

  const tlVols = candles.map((c) => c.close * (c.volume || 0));
  const tlSma = calculateSMA(tlVols, opts.volLen);
  const lastTl = tlVols[lastIdx];
  const avgTl = tlSma[lastIdx];
  const volRatio = lastTl > 0 && avgTl !== null && avgTl > 0 ? lastTl / avgTl : 0;
  if (!(volRatio >= opts.minVolRatio)) return null;

  const closes = candles.map((c) => c.close);
  const rsi = calculateRSI(closes, opts.rsiLen)[lastIdx];
  const decimals = last.close < 10 ? 4 : 2;

  return {
    price: round(last.close, decimals),
    changePct: round(prev.close > 0 ? ((last.close - prev.close) / prev.close) * 100 : 0, 2),
    volRatio: round(volRatio, 2),
    tlVol: Math.round(lastTl),
    tlAvg: Math.round(avgTl || 0),
    rsi: rsi !== null && rsi !== undefined ? round(rsi, 1) : null,
    superTrendUp: true,
  };
}

/**
 * Hacim Patlaması (Hacim Patlaması.txt): güncel hacim / 20 periyot hacim
 * ortalaması (SMA) >= 2.5 ise patlama sayılır. Kapanış >= açılış ise
 * "ALIM PATLAMA", değilse "SATIŞ PATLAMA" olur; altında kalanlar "Normal"dir.
 * Tüm hisseleri oranıyla birlikte döndürür (filtrelemez).
 */
export function analyzeHacimPatlamasi(candles, options = {}) {
  const opts = {
    volLen: 20,
    mult: 2.5,
    useEma: false,
    rsiLen: 14,
    ...options,
  };
  if (!Array.isArray(candles) || candles.length < opts.volLen + 5) return null;
  const lastIdx = candles.length - 1;
  const last = candles[lastIdx];
  const prev = candles[lastIdx - 1] || last;
  if (!last || !Number.isFinite(last.close) || last.close <= 0) return null;

  const volumes = candles.map((c) => c.volume || 0);
  const volAvgArr = opts.useEma ? calculateEMA(volumes, opts.volLen) : calculateSMA(volumes, opts.volLen);
  const volAvg = volAvgArr[lastIdx];
  const lastVol = volumes[lastIdx];
  const relVol = volAvg !== null && volAvg > 0 && lastVol > 0 ? lastVol / volAvg : 0;
  const isSpike = relVol >= opts.mult;
  const bullish = last.close >= last.open;

  const tlVols = candles.map((c) => c.close * (c.volume || 0));
  const tlSma = calculateSMA(tlVols, opts.volLen);
  const lastTl = tlVols[lastIdx];
  const avgTl = tlSma[lastIdx];

  const closes = candles.map((c) => c.close);
  const rsi = calculateRSI(closes, opts.rsiLen)[lastIdx];
  const decimals = last.close < 10 ? 4 : 2;
  const status = isSpike ? (bullish ? 'ALIM PATLAMA' : 'SATIŞ PATLAMA') : 'Normal';

  return {
    price: round(last.close, decimals),
    changePct: round(prev.close > 0 ? ((last.close - prev.close) / prev.close) * 100 : 0, 2),
    volRatio: round(relVol, 2),
    tlVol: Math.round(lastTl),
    tlAvg: Math.round(avgTl || 0),
    rsi: rsi !== null && rsi !== undefined ? round(rsi, 1) : null,
    spike: isSpike,
    bullish,
    status,
    superTrendUp: last.close >= last.open,
  };
}

/**
 * Dip Tarama (dip_tarama.txt): SuperTrend son 5 bar içinde aşağıdan yukarıya döndü
 * + hacim oranı >= 0.8 + fiyat VWMA 20 üstünde koşulunu sağlayan hisseyi döndürür.
 */
export function analyzeDipTarama(candles, options = {}) {
  const opts = {
    atrLen: 10,
    mult: 3.0,
    dipWin: 5,
    useVolFilter: true,
    volLen: 20,
    minVolRatio: 0.8,
    useVwmaFilter: true,
    vwmaLen: 20,
    rsiLen: 14,
    ...options,
  };
  if (!Array.isArray(candles) || candles.length < Math.max(opts.volLen, opts.vwmaLen) + 5) return null;
  const lastIdx = candles.length - 1;
  const last = candles[lastIdx];
  const prev = candles[lastIdx - 1] || last;
  if (!last || !Number.isFinite(last.close) || last.close <= 0) return null;

  const st = calculateSuperTrend(candles, opts.atrLen, opts.mult);
  if (st.dir[lastIdx] !== 1) return null;

  let turnIdx = -1;
  for (let i = 1; i <= lastIdx; i++) {
    if (st.dir[i] === 1 && st.dir[i - 1] === -1) turnIdx = i;
  }
  if (turnIdx < 0) return null;
  const dipBarsAgo = lastIdx - turnIdx;
  const dipOk = opts.dipWin === 0 || dipBarsAgo <= opts.dipWin;
  if (!dipOk) return null;

  const volumes = candles.map((c) => c.volume || 0);
  const volSma = calculateSMA(volumes, opts.volLen);
  const lastVol = volumes[lastIdx];
  const lastVolSma = volSma[lastIdx];
  const volRatio = lastVol > 0 && lastVolSma !== null && lastVolSma > 0 ? lastVol / lastVolSma : 1.0;
  const volOk = !opts.useVolFilter || volRatio >= opts.minVolRatio;
  if (!volOk) return null;

  const vwmaArr = calculateVWMA(candles, opts.vwmaLen);
  const vwmaVal = vwmaArr[lastIdx];
  const vwmaOk = !opts.useVwmaFilter || (vwmaVal !== null && last.close >= vwmaVal);
  if (!vwmaOk) return null;

  const closes = candles.map((c) => c.close);
  const rsi = calculateRSI(closes, opts.rsiLen)[lastIdx];
  const decimals = last.close < 10 ? 4 : 2;

  return {
    price: round(last.close, decimals),
    changePct: round(prev.close > 0 ? ((last.close - prev.close) / prev.close) * 100 : 0, 2),
    volRatio: round(volRatio, 2),
    tlVol: Math.round(last.close * (last.volume || 0)),
    rsi: rsi !== null && rsi !== undefined ? round(rsi, 1) : null,
    dipBarsAgo,
    vwma: vwmaVal !== null ? round(vwmaVal, decimals) : null,
    superTrendUp: true,
  };
}

/**
 * Hacim patlaması analizi ("fizik" yaklaşımı: Kuvvet = Hacim Oranı × Momentum).
 * - Hacim artış oranı (%)
 * - Momentumun fiyatı ne kadar sürükleyebileceği (tahmini hareket %)
 * - AI giriş / stop / kâr-al ve hedef fiyat seviyeleri
 */
export function analyzeVolumeSurgeMetrics(candles) {
  if (!candles || candles.length < 32) return null;

  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume || 0);
  const lastIdx = candles.length - 1;
  const last = candles[lastIdx];
  const prev = candles[lastIdx - 1];
  const price = last.close;
  if (!Number.isFinite(price) || price <= 0) return null;
  const decimals = price < 10 ? 4 : 2;

  // Son mum HARİÇ son 20 mumun ortalama hacmi (patlama öncesi taban)
  let sumPrev = 0;
  let countPrev = 0;
  for (let i = lastIdx - 20; i < lastIdx; i++) {
    if (i >= 0) {
      sumPrev += volumes[i];
      countPrev++;
    }
  }
  const avgVolPrev = countPrev > 0 ? sumPrev / countPrev : 0;
  const lastVol = volumes[lastIdx];
  const volRatio = avgVolPrev > 0 ? lastVol / avgVolPrev : 0;
  const volIncreasePct = avgVolPrev > 0 ? ((lastVol - avgVolPrev) / avgVolPrev) * 100 : 0;

  // Fiyat değişimleri
  const changePct1 = prev.close > 0 ? ((last.close - prev.close) / prev.close) * 100 : 0;
  const back5 = closes[Math.max(0, lastIdx - 5)];
  const back10 = closes[Math.max(0, lastIdx - 10)];
  const momentumPct = back5 > 0 ? ((price - back5) / back5) * 100 : 0;
  const momentum10Pct = back10 > 0 ? ((price - back10) / back10) * 100 : 0;

  // ATR (14)
  const atrArr = calculateATR(candles, 14);
  const atrVal = atrArr[lastIdx] ?? price * 0.02;
  const atrPct = (atrVal / price) * 100;

  // RSI (14)
  const rsiArr = calculateRSI(closes, 14);
  const rsiVal = rsiArr[lastIdx] ?? 50;

  // Yön: kısa vadeli hacim + momentum bileşimi
  const directionSign = changePct1 * 0.55 + momentumPct * 0.45 >= 0 ? 1 : -1;
  const direction = directionSign > 0 ? 'LONG' : 'SHORT';

  // FİZİK: Kuvvet = Kütle (hacim oranı) × İvme (momentum büyüklüğü)
  const force = volRatio * (Math.abs(changePct1) * 0.6 + Math.abs(momentumPct) * 0.4);
  const forceLabel = force >= 3 ? 'Güçlü' : force >= 1.5 ? 'Orta' : force >= 0.7 ? 'Zayıf' : 'Çok Zayıf';

  // Hacim artışının fiyat üzerindeki tahmini etkisi (logaritmik doyum)
  const volBoost = Math.min(3.4, 1 + Math.log2(1 + Math.max(0, volRatio)));
  const projectedMovePct = Math.min(18, atrPct * volBoost * 1.1);
  const momentumPullPct = Math.min(15, Math.abs(momentumPct) * Math.min(volRatio, 2.5) * 0.5);

  const entry = round(price, decimals);
  const stopDist = atrVal * 1.3;
  const stopLoss = round(directionSign > 0 ? price - stopDist : price + stopDist, decimals);
  const tp1 = round(price * (1 + directionSign * (projectedMovePct * 0.55) / 100), decimals);
  const tp2 = round(price * (1 + directionSign * projectedMovePct / 100), decimals);
  const tp3 = round(price * (1 + directionSign * (projectedMovePct * 1.45) / 100), decimals);
  const targetPrice = tp2;
  const risk = Math.abs(entry - stopLoss);
  const reward = Math.abs(tp2 - entry);
  const riskReward = risk > 0 ? round(reward / risk, 2) : 0;

  // Güven: hacim oranı + momentum uyumu + RSI aşırı bölgede olmaması
  const volScore = Math.min(35, Math.max(0, Math.log2(1 + Math.max(0, volRatio)) * 16));
  const momScore = Math.min(25, Math.abs(momentumPct) * 2.2);
  let rsiPenalty = 0;
  if (directionSign > 0 && rsiVal > 78) rsiPenalty = 12;
  if (directionSign < 0 && rsiVal < 22) rsiPenalty = 12;
  const confidence = Math.max(35, Math.min(95, Math.round(38 + volScore + momScore - rsiPenalty)));

  return {
    symbol: null,
    price: entry,
    changePct: round(changePct1, 2),
    volume: lastVol,
    avgVolume20: Math.round(avgVolPrev),
    volRatio: round(volRatio, 2),
    volIncreasePct: round(volIncreasePct, 1),
    momentumPct: round(momentumPct, 2),
    momentum10Pct: round(momentum10Pct, 2),
    momentumPullPct: round(momentumPullPct, 2),
    force: round(force, 2),
    forceLabel,
    atrPct: round(atrPct, 2),
    rsi: round(rsiVal, 1),
    direction,
    confidence,
    entry,
    stopLoss,
    tp1,
    tp2,
    tp3,
    targetPrice,
    projectedMovePct: round(projectedMovePct, 2),
    riskReward,
  };
}
