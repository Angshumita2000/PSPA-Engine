# PSPA Co-Pilot agent (optional)

The website works **without** this. If `AI_ENDPOINT` in `assets/js/config.js` is
empty, the Co-Pilot uses its built-in **offline analyst**, which answers from
the sheet data in the browser.

To get real Gemini answers, run a small agent server and paste its URL into
`AI_ENDPOINT`. Your Gemini key stays on that server.

> **Never put an API key in the website files.** The GitHub repo and Pages
> site are public, so anyone could copy the key.

## Contract (what the website sends and expects)

Request: `POST <AI_ENDPOINT>` with `Content-Type: text/plain`. The body is JSON:
```json
{ "question": "Which partners should procurement review?",
  "persona": "procure",
  "context": { "month": "2018-08", "kpi": {...}, "watchlist": [...], "categories": [...], "insights": [...] },
  "history": [ {"role": "user", "text": "..."}, {"role": "bot", "text": "..."} ] }
```
Response JSON:
```json
{ "answer": "markdown text (**bold**, - bullets)",
  "cards": [ {"type": "seller", "id": "<seller_id>"},
             {"type": "draft", "id": "<seller_id>"},
             {"type": "filter", "title": "Confirmed breaches", "filters": {"status": "red"}},
             {"type": "category", "peer": "Health & Beauty"},
             {"type": "evidence"} ] }
```
The UI only draws cards. The agent decides what to say and which actions to
offer, so no agent logic is hard-coded in the UI. If the agent doesn't
respond, the UI falls back to the offline analyst and says so.

## Option 1: FastAPI + Gemini (`fastapi_agent.py`)
```bash
pip install fastapi uvicorn httpx
export GEMINI_API_KEY=...        # Google AI Studio key
export ALLOWED_ORIGIN=https://jaspriyac.github.io
uvicorn fastapi_agent:app --port 8080
```
Deploy it to any Python host, such as Cloud Run or Render. Then set
`AI_ENDPOINT: 'https://<host>/ask'`.

## Option 2: n8n / Make.com
1. Create a **Webhook** node (POST) and parse the body as JSON.
2. Add a **Google Gemini** (or HTTP Request) node. Prompt it with the system
   text from `fastapi_agent.py` plus `context` and `question`, and ask for
   strict JSON.
3. Add a **Respond to Webhook** node that returns the `{answer, cards}` JSON.
   Allow CORS from `https://jaspriyac.github.io`.
4. Paste the production webhook URL into `AI_ENDPOINT`.
