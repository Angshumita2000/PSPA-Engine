# PSPA · Partner health

A static website for the PSPA seller-health engine. It runs on GitHub Pages and needs no server.

**Flow**
1. **Splash and sign-in.** Public-domain European landscape paintings change in the background (with a pause button). An opaque panel in the centre has two tabs:
   - **Existing user:** enter a work email to open the dashboard.
   - **New user:** go to **Consult us**.
2. **Consult us.** A short form: name, work email, company, role, what you want to know, and a message.
3. **App (after sign-in):** a **left sidebar** with:
   - **Tabs:** Overview · Seller health · Categories.
   - **Filters:** month, category, **vendor (seller) search** and status (all, breach, at risk, healthy).
   - **Display:** ₹ / $ and light / dark.
   - **Links:** Account · Consult us · Feedback · Ask AI (soon) · sign out.

   Picking a vendor turns the Overview scorecards into that seller's own scorecard. **Seller health** is an endless-scroll list of every seller, with summary cards that follow the filters.
4. **Overview tab (no vendor selected):**
   - **North star:** healthy sales share, with its target and trend.
   - **Four key numbers:** sales at risk, expected risk next month, sellers meeting standards, and sellers below standard.
   - **Four plain-language insights.**
   - **Trend chart and category table.**
   - **"Sellers that need attention":** each row opens a drawer with the reason and the next step.
   - **Controls:** month and category filters, a ₹ / $ currency switch, a light / dark theme toggle, and an Ask AI button (coming soon).

**Settings (`assets/js/config.js`)**
- `INR_PER_BRL`, `INR_PER_USD`: currency conversion. The source data is in R$. The values in the file are **example rates**; set your own.
- `NORTH_STAR_TARGET`: the target for healthy sales share (default 85%).
- `CONSULT_FORM_ENDPOINT` or `CONSULT_EMAIL`: where consult requests go. If both are empty, the form says it isn't connected yet and sends nothing.
- `FEEDBACK_ENDPOINT` or `FEEDBACK_EMAIL`: where feedback goes. If both are empty, the consult settings are used.
- `ALLOWED_EMAIL_DOMAINS`: optionally limit who can open the dashboard. This is a convenience, **not security**: the site is public.
- `DATA_SOURCE`: `local` (`data/pspa.json`) or `sheet` (a public Google Sheet).

**Files**
```
index.html  assets/css/app.css  assets/js/{config,data,app,motion}.js
assets/img/art/   paintings + CREDITS.md
data/pspa.json    data snapshot
scripts/xlsx_to_json.py   rebuild pspa.json from the sheet export
agent/            optional AI back end for later
```
Painting credits are in `assets/img/art/CREDITS.md`. The motion curves come from OpenDesign v0.27.4 (Apache-2.0).

## Personas (v6)

The Overview is curated for the role picked at sign-in (switch any time in the
sidebar "View as" menu or the toolbar):

| Persona | Question | Key views |
|---|---|---|
| VP / Executive | How is our seller base doing? | Avg 3-mo PHS, healthy sales %, sales at risk, verified problem sellers, Protect/Grow/Fix now/Replace tiles, monthly healthy vs at-risk bars, top-10 fix waterfall, trust badge |
| Partner manager | Who do I call this week, and why? | Big sellers to fix, sales at risk next month, sudden drops, slipping; seller vs category bars, seller-vs-courier chart, root-cause bars, priority call list |
| Procurement | Who should we renegotiate with or replace? | Weak-vendor sales, costly/slow vendors, top-10% concentration, shipping cost index; cost vs on-time quadrant, category mix, weak vendors with backups |

Shared controls: category filter, "Test different PHS priorities" sliders
(total 100%), 3-month standards popup, click-any-seller summary card, and the
"Behind the numbers" validation drawer.

### Data
* `data/pspa.json` – main sheet (scorecards, exec monthly, backtest, validation).
* `data/pspa_v3.json` – per-seller operating rates (late shipping, courier
  delays, reviews, freight) from `PSPA_v3_CausalGuard_Analysis.xlsx`:
  `python3 scripts/v3_to_json.py PSPA_v3_CausalGuard_Analysis.xlsx`
  These rates exist for Aug 2018 only; other months show a note.

## Landing page (v7)

`#/` (signed out) and `#/welcome` show a scroll-driven story before sign-in:
intro title → a pinned 3D gallery of 24 plates (c. 10,000 BCE → 2010s) flying
outward along X/Y/Z → the 2020s cover image grows in at ~70% → the intro title
fades out word by word (60–75%) and "Today, it can be measured." fades in
(80–95%) → call to action (Sign in / Consult us). Sign-in moved to `#/signin`.

* Code: `assets/js/landing.js`, styles at the end of `assets/css/app.css`.
* Words, plate list and gallery length: `LANDING` in `assets/js/config.js`.
* Libraries are bundled in `assets/vendor/` (GSAP 3.13 + ScrollTrigger +
  SplitText under the GSAP no-charge standard licence; Lenis 1.3, MIT).
* Reduced motion (or `?static=1`) shows a plain timeline grid instead.
* Plates in `assets/img/eras/` are AI-generated archival-style illustrations.

## Access, roles, backend and Stella

* The access list, access requests, feedback and the AI helper run in a private backend on **Google Cloud Run** with **Firestore** (folder `backend/`). There is no Google Sheet.
* `.github/workflows/deploy.yml` deploys the backend and this site on every push to `main`. Keys live only in GitHub Secrets. See `backend/SETUP.md`.
* **Roles:** Executive / VP is the admin (every view plus Users & access). Partner manager and Procurement lead see only their own view.
* **Empty months** show "Data not available", and charts still draw. Missing reasons show "Need more info".
* **Stella** (✦, bottom-right) answers from the dashboard data (RAG + Gemini) and says where to click.
