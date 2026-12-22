/*
  PSPA Partner Health -- settings. This is the only file you normally edit.
*/
window.PSPA_CONFIG = {
  /* ---------------------------------------------------------------- data --- */
  // 'local' = data/pspa.json in this repo. 'sheet' = live public Google Sheet.
  DATA_SOURCE: 'local',
  LOCAL_JSON: 'data/pspa.json',
  SHEET_ID: '1hkLewSeUJhqZS3c7zV9OhGbEA283nPorZx9OXQUQxZY',   // PSPA engine sheet (only used if DATA_SOURCE is 'sheet' and the sheet is public)
  RESOURCE_KEY: '',
  // Tabs written by the PSPA engine notebook: the same engine_* tabs the
  // Apps Script dashboard reads (exported to data/pspa.json by
  // scripts/engine_to_json.py).
  TABS: {
    scorecard: 'engine_scorecard',
    exec: 'engine_exec_monthly',
    watch: 'engine_watchlist',
    personas: 'engine_personas',
    personaSummary: 'engine_persona_summary',
    backtest: 'engine_backtest',
    backtestTests: 'engine_backtest_tests',
    baseline: 'engine_baseline_comparison',
    earlyWarning: 'engine_early_warning',
    hypotheses: 'engine_hypotheses_by_group',
    hypothesesAll: 'engine_hypotheses',
    drivers: 'engine_risk_drivers',
    insights: 'engine_insights',
    topBottom: 'engine_sanity_top_bottom',
    summary: 'engine_summary',
    anomaly: 'engine_anomaly_summary',
    silhouette: 'engine_silhouette',
    stability: 'engine_stability',
    sensitivity: 'engine_weight_sensitivity',
    calibration: 'engine_calibration',
    market: 'marketplace_month'
  },
  // Per-seller operating rates from the v3 CausalGuard workbook (late shipping,
  // courier delays, reviews, freight). Made by scripts/v3_to_json.py.
  V3_JSON: 'data/pspa_v3.json',

  /* ------------------------------------------------------------ personas --- */
  // Who the Overview is curated for. Users pick one at sign-in and can switch
  // in the sidebar.
  PERSONA_DEFAULT: 'exec',          // 'exec' | 'partner' | 'procurement'
  // Default PHS weights (%) for: customer experience, fulfilment reliability,
  // dispatch speed, price, consistency. Must add up to 100.
  PHS_WEIGHTS: [25, 25, 20, 15, 15],

  /* ------------------------------------------------------------ currency --- */
  // The source data is in Brazilian reais (R$). The dashboard shows rupees by
  // default and can switch to US dollars. These are EXAMPLE rates: replace
  // them with the rates you want to report at, and update RATES_NOTE.
  CURRENCY_DEFAULT: 'INR',          // 'INR' or 'USD'
  INR_PER_BRL: 16.0,                // 1 R$ = 16.00 rupees   (example rate)
  INR_PER_USD: 85.0,                // 1 US$ = 85.00 rupees  (example rate)
  RATES_NOTE: 'Example rates, set in assets/js/config.js',

  /* -------------------------------------------------------- north star --- */
  // Healthy sales share = % of sales from sellers that meet all 3-month standards.
  NORTH_STAR_TARGET: 85,            // percent

  /* -------------------------------------------------------- backend ------- */
  // Your private PSPA backend on Google Cloud Run (folder backend/ in the repo).
  // The GitHub Action fills this in automatically when it deploys, so you
  // normally leave it empty here. It holds the Gemini key, the access list
  // (Firestore), access requests + feedback, and answers the AI helper.
  // The URL itself is not a secret: every call is checked by the backend.
  // NEVER put an API key or project ID in this file.
  BACKEND_URL: '',
  // Optional "Sign in with Google" client ID (set it as the GOOGLE_CLIENT_ID
  // GitHub variable instead of editing this line).
  GOOGLE_CLIENT_ID: '',
  // true = dashboard data is fetched from the backend after sign-in.
  DATA_VIA_BACKEND: false,
  // true = old demo behaviour (no backend, any email). Keep false.
  DEMO_MODE: false,

  /* ------------------------------------------------------------- AI ------- */
  AI_NAME: 'Stella',

  /* ------------------------------------------------------- landing page --- */
  // Scroll-driven story shown before sign-in (#/ and #/welcome).
  // Images live in assets/img/eras/. The entry with cover: true is the final
  // full image (today). Edit the words freely.
  LANDING: {
    SPOT_VH: 15,                    // how many screen-heights the gallery lasts
    KICKER: '10,000 BCE → today',
    INTRO_TITLE: 'Every market has run on one question: can I trust this seller?',
    INTRO_LEDE: 'Scroll through ten thousand years of trade, from flint barter to the online marketplace.',
    SPOT_TITLE: 'For ten thousand years, trust in a seller was a handshake and a hunch.',
    OUTRO_TITLE: 'Today, it can be measured.',
    CTA_TITLE: 'Know which partners to protect, grow or fix.',
    CTA_LEDE: 'PSPA gives every seller one health score, compares it with its category and warns you a month ahead.',
    // Four short blocks under the final call to action.
    ABOUT: [
      { h: 'What we do', link: '#/overview', linkText: 'Open the dashboard', p: 'We score every marketplace seller every month, flag who is slipping before customers feel it, and tell each team what to do next: protect, grow, coach or replace.' },
      { h: 'Who we are', link: '#/insights', linkText: 'Read our insights', p: 'PSPA (Partner Synergy & Performance Analytics) is a small analytics team turning order, delivery and review data into decisions for executives, partner managers and procurement.' },
      { h: 'Our objective', link: '#/overview', linkText: 'See today’s sales at risk', p: 'Keep more of every rupee of sales with sellers customers can trust, and treat sellers fairly by separating their mistakes from courier delays.' },
      { h: 'What is the health score?', link: '#/proof', linkText: 'See how it was tested', p: 'A 0–100 Partner Health Score that compares a seller with others in its category on customer experience, reliability, speed, price and consistency. 50+ is healthy, 75+ is top tier.' }
    ],
    ERAS: [
      { src: 'assets/img/eras/01-stone-age.jpg', era: 'c. 10,000 BCE', title: 'Barter: flint for furs' },
      { src: 'assets/img/eras/02-mesopotamia.jpg', era: 'c. 3000 BCE', title: 'Mesopotamia: the first ledgers in clay' },
      { src: 'assets/img/eras/03-egypt.jpg', era: 'c. 1500 BCE', title: 'Egypt: river markets on the Nile' },
      { src: 'assets/img/eras/04-lydia-coins.jpg', era: 'c. 600 BCE', title: 'Lydia: the first coins' },
      { src: 'assets/img/eras/05-agora.jpg', era: 'c. 400 BCE', title: 'Athens: the agora' },
      { src: 'assets/img/eras/06-rome.jpg', era: 'c. 110 CE', title: 'Rome: Trajan’s Market' },
      { src: 'assets/img/eras/07-silk-road.jpg', era: 'c. 800', title: 'The Silk Road caravans' },
      { src: 'assets/img/eras/08-medieval-fair.jpg', era: 'c. 1200', title: 'Medieval fairs and guilds' },
      { src: 'assets/img/eras/09-venice.jpg', era: 'c. 1500', title: 'Venice: merchant banking' },
      { src: 'assets/img/eras/10-amsterdam.jpg', era: '1600s', title: 'Amsterdam: the first exchange' },
      { src: 'assets/img/eras/11-coffee-house.jpg', era: '1700s', title: 'London coffee-house deals' },
      { src: 'assets/img/eras/12-industrial.jpg', era: '1800s', title: 'Department stores and rail freight' },
      { src: 'assets/img/eras/13-1900s.jpg', era: '1900s', title: 'Mail-order catalogues' },
      { src: 'assets/img/eras/14-1910s.jpg', era: '1910s', title: 'The first motor delivery vans' },
      { src: 'assets/img/eras/15-1920s.jpg', era: '1920s', title: 'The cash-register general store' },
      { src: 'assets/img/eras/16-1930s.jpg', era: '1930s', title: 'Self-service groceries' },
      { src: 'assets/img/eras/17-1940s.jpg', era: '1940s', title: 'Rationing and the corner shop' },
      { src: 'assets/img/eras/18-1950s.jpg', era: '1950s', title: 'The shopping mall' },
      { src: 'assets/img/eras/19-1960s.jpg', era: '1960s', title: 'Paying by credit card' },
      { src: 'assets/img/eras/20-1970s.jpg', era: '1970s', title: 'The barcode scanner' },
      { src: 'assets/img/eras/21-1980s.jpg', era: '1980s', title: 'Shopping by TV and telephone' },
      { src: 'assets/img/eras/22-1990s.jpg', era: '1990s', title: 'The first online orders' },
      { src: 'assets/img/eras/23-2000s.jpg', era: '2000s', title: 'Marketplaces and home sellers' },
      { src: 'assets/img/eras/24-2010s.jpg', era: '2010s', title: 'Pay by phone: QR and UPI' },
      { src: 'assets/img/eras/25-2020s-cover.jpg', era: '2020s', title: 'Seller health, measured', cover: true }
    ]
  },

  /* ------------------------------------------------------- splash art ----- */
  // Public-domain European landscape paintings (Wikimedia Commons).
  SPLASH_INTERVAL_MS: 3200,
  SPLASH_ART: [
    { src: 'assets/img/art/01-bruegel-hunters-in-the-snow.jpg', title: 'Hunters in the Snow', artist: 'Pieter Bruegel the Elder', year: '1565' },
    { src: 'assets/img/art/02-constable-hay-wain.jpg', title: 'The Hay Wain', artist: 'John Constable', year: '1821' },
    { src: 'assets/img/art/03-turner-fighting-temeraire.jpg', title: 'The Fighting Temeraire', artist: 'J. M. W. Turner', year: '1839' },
    { src: 'assets/img/art/04-poussin-saint-john-on-patmos.jpg', title: 'Landscape with Saint John on Patmos', artist: 'Nicolas Poussin', year: '1640' },
    { src: 'assets/img/art/05-bruegel-harvesters.jpg', title: 'The Harvesters', artist: 'Pieter Bruegel the Elder', year: '1565' }
  ]
};
