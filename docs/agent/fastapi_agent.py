"""PSPA Co-Pilot agent -- FastAPI + Gemini (optional backend).

The GitHub Pages site POSTs {question, persona, context, history} as
text/plain JSON to this server and renders the {answer, cards} it returns.
Your Gemini key stays here on the server, never in the public website.

Run locally:
    pip install fastapi uvicorn httpx
    export GEMINI_API_KEY=...            # from Google AI Studio
    uvicorn fastapi_agent:app --port 8080
Then set AI_ENDPOINT: 'https://angshumita2000.github.io/PSPA-Engine/#/' in assets/js/config.js.
Deploy anywhere that runs Python (Cloud Run, Render, Railway, Fly.io...).
"""

import json
import os
import re

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

GEMINI_API_KEY = os.environ.get("AQ.Ab8RN6IlTVE38_IyLEqoYGJ36m42pG4g6tUUtH8fnXFjjwA0ww", "")
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
ALLOWED_ORIGIN = os.environ.get("ALLOWED_ORIGIN", "https://jaspriyac.github.io")

app = FastAPI(title="PSPA Co-Pilot agent")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[ALLOWED_ORIGIN, "http://localhost:8000"],
    allow_methods=["POST", "OPTIONS"],
    allow_headers=["*"],
)

SYSTEM = """You are the PSPA Co-Pilot, an analyst for a marketplace partner
health scorecard. Answer ONLY from the JSON context provided. Be concise
(<= 150 words), use bullet points, and use R$ for money.
Persona: {persona} (exec = Executive/VP, partner = Vendor/Partner Manager,
procure = Procurement). Tailor the answer to that persona.

Return STRICT JSON: {{"answer": "<markdown>", "cards": [ ... ]}}
Card options (use the full seller id from context):
  {{"type":"seller","id":"<seller_id>"}}
  {{"type":"draft","id":"<seller_id>"}}        -> drafts a notice
  {{"type":"filter","title":"...","filters":{{"status":"red|amber|green","action":"...","peer":"..."}}}}
  {{"type":"category","peer":"<category>"}}
  {{"type":"evidence"}}
Use at most 3 cards."""


@app.post("/ask")
async def ask(request: Request):
  body = json.loads((await request.body()) or b"{}")
  question = str(body.get("question", ""))[:1000]
  persona = str(body.get("persona", "exec"))
  context = body.get("context", {})
  history = body.get("history", [])[-6:]

  if not GEMINI_API_KEY:
    return {"answer": "The agent is running but GEMINI_API_KEY is not set.", "cards": []}

  prompt = (
      SYSTEM.format(persona=persona)
      + "\n\nCONTEXT:\n" + json.dumps(context)[:30000]
      + "\n\nHISTORY:\n" + json.dumps(history)
      + "\n\nQUESTION: " + question
  )
  url = (f"https://generativelanguage.googleapis.com/v1beta/models/"
         f"{GEMINI_MODEL}:generateContent")
  payload = {
      "contents": [{"role": "user", "parts": [{"text": prompt}]}],
      "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json"},
  }
  async with httpx.AsyncClient(timeout=30) as client:
    r = await client.post(url, params={"key": GEMINI_API_KEY}, json=payload)
  r.raise_for_status()
  text = r.json()["candidates"][0]["content"]["parts"][0]["text"]
  try:
    out = json.loads(re.sub(r"^```(json)?|```$", "", text.strip()))
  except json.JSONDecodeError:
    out = {"answer": text, "cards": []}
  out.setdefault("cards", [])
  return out
