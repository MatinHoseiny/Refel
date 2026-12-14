<p align="center">
  <img src="frontend/public/refel-favicon.svg" alt="Refel Mark" width="64" />
</p>

<h1 align="center">REFEL</h1>

<p align="center">
  <strong>The Anti-Loom Weekly Check-In &amp; Client Review Studio for Online Gym, Physique, and Nutrition Coaches.</strong>
</p>

<p align="center">
  Zero-login client check-ins · Deterministic Silent-Drift Churn Radar · 45-second Coach Voice Notes · Branded Weekly Review Cards
</p>

---

## What Refel Does

Online coaches lose hours every weekend chasing check-ins across Google Forms, spreadsheets, WhatsApp photos, and 10-minute Loom recordings — while quietly losing clients who drift off-plan before cancelling.

**Refel streamlines the entire weekly coaching loop into three steps:**

1. **90-Second Zero-Login Client Check-In (`/c/:token`)**
   - Every client receives one private magic link — no app install, no password, mobile-first.
   - Logs body weight (`kg` / `lb`), sleep, waist, training & nutrition adherence, 1–5 biofeedback (energy, stress, digestion), reflections, client-side compressed progress photos, and optional **Food Log Import** (auto-parses CSV exports from MyFitnessPal, MacroFactor, Cronometer including `kJ` → `kcal`, Lose It!, Yazio, or accepts weekly summary screenshots & manual 7-day averages).

2. **Keyboard-Fast Coach Speed Studio (`/app`)**
   - Priority-sorted Speed Inbox with `J` / `K` keyboard navigation and `All / Inbox / Risk` filters.
   - **Deterministic Silent-Drift Churn Engine:** Automatically surfaces overdue check-ins, >15% adherence drops, low sleep averages, and unopened previous Review Cards — with zero LLM guesswork.
   - Unified review brief: 4 KPI cards with Week-over-Week and total deltas, Food Log 7-day average strip, multi-week SVG trajectory sparklines (`Weight`, `Training %`, `Sleep`), interactive Before/After photo comparison slider, and a quiet optional **Quarterly Labs Drawer** (Zero-Retention PDF parsing).

3. **Branded Anti-Loom Weekly Review Card (`/r/:token`)**
   - Record a crisp 45-second coach voice note directly in the studio, tap action chips, set next week's focus/targets, and publish with `Cmd/Ctrl + Enter` (with local draft autosave).
   - Clients receive a clean, branded shareable Review Card — and coaches see live open tracking (`Viewed`).

---

## Security & Architecture Highlights

- **Scoped Private Media:** Client progress photos, nutrition screenshots, and coach voice notes are **never** mounted publicly. Coach playback uses short-lived (30-min), media-scoped JWTs (`scope="media"`), strictly isolated from session Bearer tokens (`scope="session"`).
- **Upload & Payload Hardening:** Bounded streaming reads, binary magic-byte signature verification (JPEG/PNG/WebP, WebM/Ogg/MP4/MP3/WAV, PDF), strict filename/path-traversal guards, and bcrypt 72-byte bounds.
- **Zero-Retention Labs:** Raw uploaded lab PDFs are deleted immediately in a `finally:` block right after structured biomarker extraction.
- **Defenses Built In:** Sliding-window per-IP & per-token rate limiting, security response headers (`nosniff`, `DENY`, `no-referrer`, `no-store`), production weak-secret startup guard, and multi-tenant ownership checks on every coach endpoint.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, Framer Motion, Lucide Icons, Custom CSS Tokens |
| Backend | FastAPI (Python), Async SQLAlchemy 2, PostgreSQL 15 |
| Auth & Security | JWT (`python-jose`), Bcrypt (`passlib`), Scoped Media Tokens |
| Optional AI OCR | Google Gemini Vision (optional — core studio, churn engine, and CSV nutrition parser run 100% deterministically without an API key) |
| Deployment | Docker & Docker Compose |

---

## Quick Start (Docker)

1. Clone the repository and configure environment variables:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL, FastAPI backend, and Vite frontend:
   ```bash
   docker compose up --build
   ```
3. Open **http://localhost:3000** (or your configured `FRONTEND_PORT`) and click **Explore Live Studio** to launch the pre-seeded demo workspace (4 realistic clients, multi-week trends, Before/After comparison photos, food logs, and sample labs).

---

## Project Structure

```text
Refel/
├─ backend/
│  ├─ api/routes/         # auth.py, studio.py, public.py
│  ├─ migrations/         # PostgreSQL schema migrations (001–006)
│  ├─ services/           # churn_engine, nutrition_parser, media, rate_limit, lab_extractor, demo_seeder
│  ├─ auth.py             # Session + scoped media JWT & bcrypt guards
│  ├─ config.py           # Environment & directory configuration
│  ├─ models.py           # SQLAlchemy ORM models
│  └─ main.py             # FastAPI app, security headers & startup guards
├─ frontend/
│  ├─ public/             # Official F1 favicon, editorial photography & hero motion video
│  └─ src/
│     ├─ components/      # LandingPage, AuthPage, CoachStudio, ClientCheckInPage, ClientReviewCard, LabsDrawer, etc.
│     ├─ context/         # Bone Ivory / Obsidian theme context
│     ├─ styles/          # Unified design tokens & typography
│     └─ utils/           # Axios API client, unit conversion, canvas image compressor
├─ docker-compose.yml
├─ .env.example
└─ README.md
```

---

## License

MIT License — see [LICENSE](LICENSE).
