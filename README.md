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

Uygulama Cloudflare Workers üzerinde yayında: **https://finhub-ai.darkeaglehome.workers.dev**

- API istekleri `worker/index.mjs` içinde işlenir, statik dosyalar `dist` klasöründen sunulur.
- Mum verileri ve liste verileri Cloudflare KV (`FINHUB_KV`) içinde saklanır. Sunucu her seferinde tüm veriyi çekmez; son mumdan sonraki eksik tarihleri Yahoo'dan alıp mevcut veriyle birleştirir.
- Yayınlama: `npm run build` sonrası `wrangler deploy`.

## Ortam Değişkenleri

- `GEMINI_API_KEY` (isteğe bağlı): AI derin yorumu için Gemini anahtarı. Anahtar arayüzden de girilebilir.
