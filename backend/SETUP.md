# PSPA: deploy everything from GitHub (no Google Sheet)

One push to `main` deploys both parts:

| Part | Where it runs | What it does |
|---|---|---|
| `docs/` (the website) | **GitHub Pages** | Landing story, sign-in, dashboard, Stella |
| `backend/` | **Google Cloud Run** (your project) | Access list, sign-in checks, admin, feedback, the AI helper |
| Storage | **Firestore** (same project) | `pspa_users`, `pspa_feedback`, `pspa_agent_log`. Replaces the Sheet |
| Secrets | **GitHub → Settings → Secrets and variables → Actions** | API key, admin email, session secret. Never in the code |

`.github/workflows/deploy.yml` does it all. You never run deploy commands yourself after the one-time setup.

---

## 1. Put the files in your repo
Unzip and copy these to the **root** of `Angshumita2000/PSPA-Engine`, replacing the old `docs/`:
```
docs/        the website
backend/     the server (Python)
.github/     the GitHub Action (a hidden folder; on a Mac press Cmd+Shift+. to see it)
```
In the GitHub web UI, use **Add file → Upload files**, then drag all three folders.

## 2. One-time Google Cloud setup (≈10 min, in Cloud Shell)
Open https://console.cloud.google.com → choose **your project** → click **Activate Cloud Shell** (`>_`, top right) and paste, replacing the first line:

```bash
PROJECT=your-project-id
REGION=asia-south1
gcloud config set project $PROJECT
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  firestore.googleapis.com aiplatform.googleapis.com iam.googleapis.com

# Firestore database (replaces the Sheet)
gcloud firestore databases create --location=$REGION

# Account GitHub uses to deploy
gcloud iam service-accounts create pspa-deployer --display-name="PSPA GitHub deployer"
DEPLOYER=pspa-deployer@$PROJECT.iam.gserviceaccount.com
for R in roles/run.admin roles/cloudbuild.builds.editor roles/artifactregistry.admin roles/storage.admin \
         roles/iam.serviceAccountUser roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding $PROJECT --member=serviceAccount:$DEPLOYER --role=$R --condition=None -q >/dev/null
done

# Account the backend runs as: needs Firestore (+ Vertex AI if you use the project instead of an API key)
PN=$(gcloud projects describe $PROJECT --format='value(projectNumber)')
RUNTIME=$PN-compute@developer.gserviceaccount.com
for R in roles/datastore.user roles/aiplatform.user roles/run.builder; do
  gcloud projects add-iam-policy-binding $PROJECT --member=serviceAccount:$RUNTIME --role=$R --condition=None -q >/dev/null
done

# Key for GitHub (copy the printed JSON, then the file is deleted)
gcloud iam service-accounts keys create key.json --iam-account=$DEPLOYER && cat key.json && rm key.json
```

> If key creation is blocked by an organisation policy, use **Workload Identity Federation** instead. Set the GitHub variables `GCP_WIF_PROVIDER` and `GCP_DEPLOY_SA` and skip `GCP_SA_KEY`; the workflow supports both.

## 3. Add the settings in GitHub
Go to Repo → **Settings → Secrets and variables → Actions**.

**Secrets** (hidden; this is the ONE place for your key):

| Name | Value |
|---|---|
| `GCP_SA_KEY` | the JSON printed in step 2 |
| `GEMINI_API_KEY` | your Gemini API key *(leave out to use Vertex AI in your project instead)* |
| `SESSION_SECRET` | any long random text, e.g. 40+ letters and numbers |
| `ADMIN_EMAILS` | your Gmail, always admin (comma-separate several) |

**Variables** (not secret):

| Name | Value | Notes |
|---|---|---|
| `GCP_PROJECT_ID` | your project ID | required |
| `GCP_REGION` | `asia-south1` | where the backend runs |
| `AUTO_APPROVE` | `true` | new users get in right after the form, with the role they picked |
| `REQUIRE_APPROVAL_FOR` | *(empty)* or `exec` | **recommended `exec`**, see the warning below |
| `ALLOWED_EMAIL_DOMAINS` | e.g. `yourcompany.com` | optional: only these domains may request access |
| `GOOGLE_CLIENT_ID` | OAuth client ID | optional: verified "Sign in with Google" |

> **Warning:** with `AUTO_APPROVE=true` and `REQUIRE_APPROVAL_FOR` empty (what you asked for), **anyone** who fills the form and picks *Executive / VP* immediately gets the admin view. They can then see and change everyone's access. Setting `REQUIRE_APPROVAL_FOR=exec` keeps Partner manager and Procurement self-service, but Executive requests wait for an existing admin to approve them in **Users & access**. Partner and Procurement users only ever see their own view.

## 4. Switch Pages to GitHub Actions
Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
This replaces the old "Deploy from branch /docs" setting.

## 5. Push and watch it deploy
Commit, or open **Actions → Deploy PSPA → Run workflow**. In about 4 minutes:
- **Backend (Cloud Run)** finishes and shows *Backend live: https://pspa-backend-….run.app*.
- **Site (GitHub Pages)** publishes the site with that URL filled in automatically.

Your site: `https://angshumita2000.github.io/PSPA-Engine/`

## 6. Test
1. Sign in with your `ADMIN_EMAILS` Gmail: you see every tab plus **Users & access**.
2. In a private window, choose **New user → Request access** and pick *Procurement*. You land straight on the Procurement view, with no other tabs.
3. Click the ✦ star and ask "hi", then "How is seller 1025f0e2 doing?".
4. In **Users & access**, change that user's role or remove their access. It takes effect within 5 minutes.

## How the pieces stay private
- The API key only exists as a GitHub Secret, and as a setting on the Cloud Run service. It is never in the repo or the website.
- The website only knows the backend URL. Every call needs a signed session issued after the access check. Admin calls also need the Executive role. Calls from other websites are refused, because `ALLOWED_ORIGINS` defaults to your GitHub Pages address.
- Limits: 20 sign-in attempts and 6 access requests per 10 min / 1 h per connection; 30 questions to Stella per user per 10 min.
- Cost: Cloud Run and Firestore free tiers cover a dashboard this size. Gemini API usage is billed by Google AI Studio or Vertex AI as usual.

## Stella (RAG + Gemini)
- The GitHub Action copies `docs/data/*.json` into the backend at deploy time.
- The backend turns them into ~320 short facts: one per seller, category and month, plus a glossary, top risks and validation. For each question it picks the 7 best matches.
- Gemini sees only those facts and a navigation guide for the user's role. It must answer "Data is not available for that." when the facts don't cover the question, and it ends with "Where to find it:".
- Greetings and small talk are answered without data.

## Changing things later
- **Data:** replace `docs/data/pspa.json` / `pspa_v3.json` and push. Both the site and Stella update.
- **Backend code:** edit `backend/` and push.
- **Settings:** change a GitHub variable or secret, then Actions → Run workflow.
