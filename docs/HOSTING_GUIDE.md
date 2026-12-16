# Publish PSPA · Partner health on GitHub Pages

**Repo:** https://github.com/jaspriyac/PSPA_Engine
**Live URL after setup:** https://jaspriyac.github.io/PSPA_Engine/
**Download:** `PSPA_Engine_v5_docs.zip` (one `docs/` folder)

## Step 1: Replace the old site
1. Unzip `PSPA_Engine_v5_docs.zip`.
2. In the repo, delete the existing `docs/` folder. On github.com: open each file → **⋯ → Delete file** → commit. Or with git: `git rm -r docs`.
3. Click **Add file → Upload files**, drag in the new **`docs`** folder, and **Commit changes** to `main`.
4. Check that these exist: `docs/index.html`, `docs/assets/img/art/01-bruegel-hunters-in-the-snow.jpg` and `docs/data/pspa.json`. If `docs/.nojekyll` is missing, create it as an empty file.

```bash
# or with git
git clone https://github.com/jaspriyac/PSPA_Engine.git && cd PSPA_Engine
git rm -r --ignore-unmatch docs && unzip /path/to/PSPA_Engine_v5_docs.zip
git add docs && git commit -m "PSPA v4: splash sign-in, consult form, clean dashboard" && git push
```

## Step 2: Turn on Pages (skip if already on)
Go to **Settings → Pages**, set **Deploy from a branch**, branch `main`, folder `/docs`, then **Save**. Wait 1–2 minutes.

## Step 3: Before sharing the link
- [ ] **Consult and feedback forms:** set `CONSULT_FORM_ENDPOINT` (a form service URL) or `CONSULT_EMAIL`, and optionally `FEEDBACK_ENDPOINT` / `FEEDBACK_EMAIL`, in `docs/assets/js/config.js`. Until you do, the form tells visitors it isn't connected and sends nothing.
- [ ] **Currency:** set `INR_PER_BRL` and `INR_PER_USD` to the rates you want to report at. The file ships with example rates.
- [ ] **Data:** confirm it's OK for this data to be public. The repo and the site are public.

## Step 4: Check it
- [ ] The paintings change roughly every 3 seconds, and **Pause background** stops them.
- [ ] **Existing user** + an email opens the dashboard. **New user → Consult us** opens the form.
- [ ] The month and category filters, ₹ / $ switch and Light / Dark button all update the page.
- [ ] The sidebar tabs (Overview, Seller health, Categories) switch views. Account, Consult us and Feedback open their pages.
- [ ] Type a seller ID (e.g. `1025f0e2`) in **Vendor**: the Overview scorecards change to that seller.
- [ ] **Seller health** loads more sellers as you scroll, and the status buttons narrow the list.

## Updating the data
Download the Google Sheet as .xlsx → run `python3 docs/scripts/xlsx_to_json.py file.xlsx` → upload the new `docs/data/pspa.json`.
