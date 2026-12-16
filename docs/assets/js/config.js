/*
  PSPA Partner Health -- settings. This is the only file you normally edit.
*/
window.PSPA_CONFIG = {
  /* ---------------------------------------------------------------- data --- */
  // 'local' = data/pspa.json in this repo. 'sheet' = live public Google Sheet.
  DATA_SOURCE: 'local',
  LOCAL_JSON: 'data/pspa.json',
  SHEET_ID: '1mPK_Z630Wi8qa5_4ZUDuWsvRi92GhoTBhr-Ns7lMN-I',
  RESOURCE_KEY: '0-rP_yq6yB0Q3R7UppJrzTgQ',
  TABS: {
    scorecard: 'pspa_scorecard_2018',
    exec: 'pspa_exec_monthly',
    watch: 'pspa_live_watchlist',
    personas: 'pspa_seller_personas',
    backtest: 'pspa_backtest_2017_2018',
    earlyWarning: 'pspa_early_warning_overall',
    hypotheses: 'pspa_hypotheses_by_group'
  },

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

  /* -------------------------------------------------------- sign-in ------- */
  // Demo access only: any well-formed email opens the dashboard. To limit it to
  // your company, list domains, e.g. ['google.com']. This is NOT security --
  // everything on a public GitHub Pages site can be read by anyone.
  ALLOWED_EMAIL_DOMAINS: [],

  /* -------------------------------------------------------- consult form --- */
  // Where "Consult us" requests go. Pick ONE:
  //  - CONSULT_FORM_ENDPOINT: a form service URL that accepts JSON POST
  //    (e.g. a Formspree / Google Apps Script / n8n webhook URL).
  //  - CONSULT_EMAIL: opens the visitor's email app with the form filled in.
  // If both are empty, the form says it is not connected yet and sends nothing.
  CONSULT_FORM_ENDPOINT: '',
  CONSULT_EMAIL: '',
  // Feedback form (sidebar → Feedback). Falls back to the consult settings.
  FEEDBACK_ENDPOINT: '',
  FEEDBACK_EMAIL: '',

  /* ------------------------------------------------------------- AI ------- */
  // The "Ask AI" button only explains that AI answers are coming. See agent/.
  AI_ENDPOINT: '',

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
