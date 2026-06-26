# GIS AI Server (secure Gemini proxy)

This small Node/Express server keeps your Gemini API key private. The website/app
sends questions here; this server calls Gemini and returns the answer. The key is
never exposed to the browser.

## Run locally
1. `cd server`
2. `cp .env.example .env` and set GEMINI_API_KEY (use a NEW key).
3. `npm install`
4. `npm start`  -> http://localhost:8787
5. Health check: GET http://localhost:8787/api/ai/health

## Endpoint
POST /api/ai/chat
Body: { "messages": [{ "role": "user", "content": "..." }], "config": { "systemPrompt": "...", "knowledge": "...", "temperature": 0.4 } }
Response: { "answer": "...", "usage": {...} }

## Deploy (pick one)
- Render / Railway / Fly.io / a VPS (Node 18+). Set the same env vars there.
- Or Firebase Cloud Functions (requires the Blaze plan).
Set the frontend env `VITE_AI_API_BASE` to this server's public URL.

## Security
- Key only in .env (never committed, never sent to client).
- CORS limited to ALLOWED_ORIGINS. Rate limited per IP. Input validated.
- The model is told to answer only from the approved knowledge and to say
  "I don't have information about this." when unsure.
