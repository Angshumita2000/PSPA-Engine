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
