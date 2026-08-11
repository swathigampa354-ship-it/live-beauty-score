# Live‑Beauty‑Score ✨

**Instant AR makeup + real‑time beauty scoring**
Built for the **YouCam API Hackathon** (Devpost)

[![CI](https://github.com/your‑handle/live-beauty-score/actions/workflows/ci.yml/badge.svg)](https://github.com/your‑handle/live-beauty-score/actions/workflows/ci.yml)

---

## 🎯 What it does

- **On‑device face mesh** (Google Mediapipe, 478 landmarks + 52 blendshapes) runs at 30–60 fps entirely in the browser.
- A **beauty‑score gauge** (0–100) driven by real facial geometry (symmetry, proportions, harmony) — plus an **emotion‑aware particle system** — confetti when you're happy, rain when you're sad, sparkles when you're surprised, embers when you're angry.
- **Landmark‑anchored AR makeup**: lip tint that tracks your mouth, eyeshadow, blush, glow — with a live filter picker.
- **YouCam Cloud mode** (optional, unit‑conserving): with a real API key on the backend, the app calls YouCam's **`skin-tone-analysis`** and **`skin-analysis`** endpoints to add a genuine cloud‑powered **Glow Score** (skin health: radiance, firmness, texture, pores) that blends into your beauty score, plus a real skin‑tone chip. The UI shows a live unit counter.
- **AI Studio** — real YouCam transformations of your live frame (all verified live):
  - 💄 **AI Makeup** (1u) — YouCam AI applies your current lip/blush/eyeshadow config → before/after comparison slider
  - 🧓 **Time Machine** (2u) — AI aging series (age 12 → 40+) in a grid
  - 🧬 **Skin Type** (10u) — Fitzpatrick I–VI classification with descriptions
  - 📋 **Full Skin Report** (16u) — all 14 skin concerns scored + detection mask overlays + overall score + skin age
- **Multi‑key rotation**: set `YOUCAM_API_KEYS=sk-a,sk-b,sk-c` (comma‑separated team keys) and the proxy round‑robins them — more keys = more budget, zero code changes.
- **Zero‑credential demo mode**: without a key, the full on‑device pipeline keeps every feature working.

All heavy vision runs client‑side (privacy‑friendly — your video never leaves your device); only tiny JPEG snapshots are sent to YouCam when cloud scoring is enabled.

## 🔌 Real YouCam API integration (v2, **verified live Aug 2026**)

The YouCam API is **server‑to‑server** (`/s2s/`) — browsers get CORS errors, and the key must never ship to the client. All calls go through a tiny proxy (`/api/youcam` — a Vercel serverless function in production, `npm run proxy` locally).

**Workflow:** upload snapshot (`POST /s2s/v2.0/file/{slug}` + presigned S3 PUT) → run task (`POST /s2s/v2.0/task/{slug}`) → poll (`GET /s2s/v2.0/task/{slug}/{task_id}`).

| UI feature | Real YouCam endpoint | Frequency | Real cost |
|-----------|---------------------|-----------|-----------|
| Beauty score (geometry) | **On‑device** (Mediapipe) | every frame | free |
| Emotion + particles | **On‑device** (blendshapes) | every frame | free |
| **Glow score** (skin health) | `task/skin-analysis` (radiance, firmness, texture, pore) | manual / 2 min / 10 min | **9 units/task** (SD, 1–4 concerns) |
| **Skin age** | same `skin-analysis` response (`skin_age` entry) | same cadence | included above |
| **Skin tone** chip | `task/skin-tone-analysis` | once per session + button | **20 units/task** |
| Upload + polling | `file/{slug}` + `task/{slug}/{id}` | per call | free |
| 💄 AI Makeup | `task/makeup-vto` (lip/blush/eyeshadow from your filter config) | on demand | 1 unit |
| 🧓 Time Machine | `task/aging` | on demand | 2 units |
| 🧬 Skin Type | `task/fitzpatrick-scale-analyzer` | on demand | 10 units |
| 📋 Full Skin Report | `task/skin-analysis` (14 concerns) | on demand | 16 units |

> **Verified live** with a real hackathon API key: skin-analysis returns `data.results.output[]` with `{type, ui_score, raw_score, mask_urls}` plus `all` (overall) and `skin_age` entries; skin-tone returns `data.results.color.skin_color` (hex) + `face_quality`. Snapshots are **face‑cropped** (the analyzers reject faces that are too small in-frame). Errors and polling consume 0 units.

**Units strategy (1,000 hackathon units):** units are only charged on *successful* tasks; errors/polls are free. Official pricing = 9 u (glow) + 20 u (tones) ⇒ the grant ≈ **~34 full cloud scores**. The app defaults to **Manual** cadence (spend only when you press the button), offers conservative 2 min / 10 min auto cadence for Glow only, keeps Tones once-per-session, and shows the live unit counter + per-action cost in the UI. (Verified: one "Glow score" press consumed exactly 29 units.)

## 📦 Tech stack

| Layer | Tech | Why |
|------|------|-----|
| Frontend | React 18 + TypeScript (Vite) | Fast HMR, typed, tiny bundle |
| Styling | MUI v5 (Material‑UI) | Accessible, responsive components |
| State | Zustand | Minimal global store, no boilerplate |
| Vision | Mediapipe **Tasks‑Vision FaceLandmarker** (WebGL) | 478‑point mesh + blendshapes, GPU‑accelerated, zero API cost |
| AR rendering | Canvas 2D + custom particle engine | Lightweight, no heavy 3D libs |
| API client | Typed `fetch` client + serverless proxy (`src/utils/youcam.ts`, `api/youcam.mjs`) | Calls real v2 endpoints: `skin-analysis` + `skin-tone-analysis` |
| Deployment | Vercel (static site, HTTPS) | Instant public demo URL |
| Tests / CI | Vitest + React Testing Library + GitHub Actions | lint → unit tests → build on every push |

> **Note on the SDK:** the original brief referenced an npm package that isn't on the public registry, so the client is a small, typed, dependency‑free implementation of the documented v2 flow (upload → task → poll).

## 🛠️ Getting started (local)

**Prerequisites:** Node 20+ and npm.

```bash
git clone https://github.com/<your-handle>/live-beauty-score.git
cd live-beauty-score
npm ci

# optional: add your YouCam API key (server-side only!)
cp .env.example .env
# edit .env → set YOUCAM_API_KEY=sk-...   (redeem your hackathon code first:
# yce.makeupar.com/api-console → Account → Redeem Code → 1,000 units)

npm run proxy      # terminal 1: local YouCam proxy on :8787
npm run dev        # terminal 2: http://localhost:5173
```

Open the URL, click **Start Live Camera** (grant permission) — or **Watch Demo Reel** if you're on a machine without a camera. Enable **YouCam Cloud** in the panel below the camera to spend units.

Run checks:

```bash
npm run lint   # TypeScript type-check
npm test       # unit tests
npm run build  # production bundle
```

## 🚀 Deploy to Vercel (one click)

1. Push this repo to GitHub.
2. In Vercel: **New Project → Import Git Repository** (framework preset: Vite — auto-detected; the `api/` folder is picked up as serverless functions automatically).
3. Add the env var under **Project Settings → Environment Variables**:

   | Key | Value |
   |-----|-------|
   | `YOUCAM_API_KEY` | your API key *(optional — app runs on-device without it)* |
   | `YOUCAM_API_KEYS` | comma‑separated team keys, rotated round‑robin *(optional)* |

4. **Deploy** → you get `https://live-beauty-score.vercel.app` — paste that into Devpost's *Live Demo* field.

> No key is ever bundled into the frontend — the serverless function reads `YOUCAM_API_KEY` and proxies every call.

## 📊 API mapping table (for the judges)

| UI feature | YouCam endpoint | Frequency | Payload |
|-----------|----------------|-----------|---------|
| Glow Score (skin health) | `POST /s2s/v2.0/task/skin-analysis` (radiance/firmness/texture/pore) | manual / 30 s / 10 s cadence | 480×360 JPEG ≈ 30–60 KB |
| Skin tone chip | `POST /s2s/v2.0/task/skin-tone-analysis` | same cadence | same JPEG |
| Upload / polling | `POST /s2s/v2.0/file/{slug}` + `GET /s2s/v2.0/task/{slug}/{task_id}` | per call | — |
| Beauty score (geometry) | **On-device** (Mediapipe, free) | every frame | — |
| Emotion / particles | **On-device** (blendshapes, free) | every frame | — |

> Every API call is proxied via `/api/youcam` (Vercel serverless fn / local dev proxy) — the API key never reaches the browser. Units are charged only on successful tasks; ~1 unit each on the free tier.

## 🏗️ Architecture

```
Browser (HTTPS)
 ├─ <video> ──► Mediapipe FaceLandmarker (WASM/WebGL, on-device)
 ├─ Canvas 2D overlay: makeup + wireframe + particles
 ├─ Every N s (manual/30s/10s) ──► YouCam Cloud (proxied): skin-analysis + skin-tone-analysis
 ├─ Zustand store ──► ScoreGauge, EmotionBadge, FilterPicker (MUI)
 └─ Deployed as a static site on Vercel
```

- `src/utils/youcam.ts` — typed YouCam v2 client (through the proxy) + snapshot capture
- `src/utils/youcamParsers.ts` — tolerant parsers for skin-analysis / skin-tone-analysis results
- `src/utils/beauty.ts` — on-device emotion classifier, geometry beauty score, skin‑tone sampler
- `src/utils/canvasOverlay.ts` — AR renderer + particle engine
- `src/components/FaceMesh.tsx` — vision pipeline (live camera + demo reel) + hybrid on-device/cloud scoring
- `api/youcam.mjs` + `lib/youcamProxy.mjs` — serverless proxy (Vercel) with the API key
- `scripts/dev-proxy.mjs` — local proxy for development
- `public/vendor/wasm` + `public/models` — vendored Mediapipe runtime (no CDN dependency; works offline & in sandboxed previews)

## 🧪 Testing & CI

Unit tests (Vitest + React Testing Library) cover the store, the emotion classifier, the beauty‑score heuristic, skin‑tone sampling, and the landing UI. GitHub Actions runs **type‑check → tests → build** on every push (`npm run lint && npm test && npm run build`).

## 🧪 E2E smoke test

`npm run smoke` drives the app in headless Chromium (with a fake webcam) and verifies: landing → demo reel paints frames → beauty score updates → live-camera pipeline scores a face. Screenshots land in `docs/screenshots/`.

## 🎬 Pitch video script (~90 s)

> "Hi, we're **Team Pixel‑Glow**.
> **Problem:** People love trying makeup online, but most AR try‑on tools are slow, bandwidth‑heavy, and give no objective feedback on how a look suits them.
> **Solution:** **Live‑Beauty‑Score** combines on‑device Mediapipe face tracking (30 fps) with YouCam's **Skin AI** endpoints. The webcam shows a live makeup filter anchored to the face; every snapshot sent to YouCam returns **skin health scores** (glow) and **skin tone**, updating a gauge and switching particle effects — confetti when you're happy, rain when you're sad.
> **Tech:** React + TypeScript, MUI, Zustand, Mediapipe Tasks‑Vision, Vercel. Everything runs in the browser — private, fast, and well under the 2 000 calls/day sandbox quota.
> **Demo:** *(show webcam feed, the gauge updating, confetti/rain responding to emotion)*.
> That's Live‑Beauty‑Score — a fast, fun, commercially viable AR makeup experience. Thank you!"

## 📁 Repository layout

```
live-beauty-score/
├─ .github/workflows/ci.yml        # CI: lint → test → build
├─ api/youcam.mjs                  # Vercel serverless proxy (holds the API key)
├─ lib/youcamProxy.mjs             # shared proxy logic (upload → task → poll)
├─ public/
│  ├─ vendor/wasm/                 # vendored Mediapipe WASM
│  ├─ models/face_landmarker.task  # face landmarker model (3.7 MB)
│  ├─ assets/                      # logo, makeup/confetti/rain/sparkle sprites
│  └─ demo/                        # sample faces for the demo reel
├─ src/
│  ├─ components/                  # FaceMesh, ScoreGauge, EmotionBadge, FilterPicker, CloudPanel, StartScreen
│  ├─ utils/                       # youcam.ts, youcamParsers.ts, beauty.ts, canvasOverlay.ts
│  ├─ __tests__/                   # unit tests
│  ├─ store.ts                     # Zustand global store
│  └─ App.tsx
├─ .env.example
├─ scripts/vendor.mjs              # re-vendors WASM + model on install
├─ scripts/dev-proxy.mjs           # local dev proxy (npm run proxy)
└─ README.md
```

## 🏁 Hackathon logistics (checked Aug 2026)

- **Theme:** YouCam API Skin AI & Apparel VTO Hackathon (Perfect Corp). Our entry covers the **Skin AI** pillar.
- **Deadline:** Aug 17, 2026, 11:45 AM EDT (submissions; judging Aug 18–31).
- **Free units:** 1,000 per registered participant (redeem code, non-transferable, 90-day validity).
- **Rules:** repo must be public (or shared with `contact_event@PerfectCorp.com`); include screenshots + a 1–3 min demo video (YouTube/Vimeo/Youku); winners must join an exit interview. Individuals may join multiple teams — but each submission must be a distinct project.
- **Do not** create multiple accounts to farm free units — that's a ToS/rules violation and risks disqualification. Every real team member can legitimately redeem their own 1,000-unit code.

## 📄 License

MIT — image assets shipped as CC‑0 (replace them with your own graphics anytime).

---

*Good luck to all participants — go build something beautiful! 🚀*
