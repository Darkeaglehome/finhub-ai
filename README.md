# FinHub AI

TradingView tarzı grafik, teknik göstergeler ve AI destekli analiz içeren işlem terminali.

## Özellikler

- Canlı Yahoo Finance verisi (hisse, ETF, endeks, emtia, döviz, kripto, BIST)
- TradingView Lightweight Charts grafiği ve göstergeler (EMA, Bollinger, VWAP, Ichimoku, PSAR, SuperTrend, Lineer Regresyon Kanalı, Fibonacci, Destek/Direnç, Elliott)
- Alt osilatör paneli (RSI, MACD, Stoch RSI, Stochastic, CMF, OBV, Net Hacim, ATR, Z-Score, Vortex, ADX, Awesome Oscillator)
- Kıtalara göre endeks sekmeleri, döviz çapraz kurları ve kripto listesi
- Kişisel izleme listesi (Listeye Ekle / Listemden Çıkar)
- AI Long/Short analiz paneli

## Geliştirme

```bash
npm install
npm run build
npm start
```

Uygulama `http://localhost:3001` adresinde açılır.

## Canlı Yayın

Render üzerinde `render.yaml` ile otomatik yayınlanır. Render, GitHub deposundaki her değişiklikte yeniden derler ve başlatır.

Not: Ücretsiz Render planında dosya sistemi geçicidir. Önbellek ve kullanıcı listesi yeniden başlatmada sıfırlanabilir; sunucu bunları kendisi yeniden oluşturur.
