<div align="center">

# AdMob Analytics Pro

**A zero-dependency, single-page analytics dashboard for Google AdMob publishers**

Sign in with Google → pull live AdMob reports → get revenue KPIs, mediation waterfall analysis, automated problem detection and prioritized optimization suggestions — entirely in the browser, with no backend and no build step.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Chart.js](https://img.shields.io/badge/Chart.js-FF6384?style=flat-square&logo=chartdotjs&logoColor=white)
![Google AdMob API](https://img.shields.io/badge/Google-AdMob%20API-4285F4?style=flat-square&logo=google&logoColor=white)
![OAuth 2.0](https://img.shields.io/badge/Auth-Google%20OAuth%202.0-4285F4?style=flat-square&logo=google&logoColor=white)
![Dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen?style=flat-square)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

Built by **Syed Muhammad Hamza**

</div>

---

## Table of Contents

- [Overview](#overview)
- [What I Built](#what-i-built)
- [Screenshots](#screenshots)
- [Features](#features)
- [Tech Stack & Tools](#tech-stack--tools)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Credentials & Security](#credentials--security)
- [Usage](#usage)
- [Documentation](#documentation)
- [Author](#author)
- [License](#license)

---

## Overview

Google AdMob gives publishers raw reports, but turning those reports into decisions (where is revenue leaking? which ad unit is underperforming? which mediation network deserves a higher waterfall position?) usually means exporting spreadsheets and comparing numbers manually.

**AdMob Analytics Pro** is a single-page dashboard that solves this directly:

- authenticates with **Google OAuth 2.0** (read-only AdMob scope),
- calls the **Google AdMob API v1** for network and mediation reports,
- normalizes the report rows into a unified summary,
- renders KPIs and interactive charts, and
- runs a **rule-based diagnostics engine** that ranks problems by impact and produces prioritized optimization suggestions.

It also ships with a **demo mode**, so anyone can explore the full UI without any credentials or AdMob account.

## What I Built

This is an end-to-end front-end project that I designed and implemented solo:

- **Product & UX** — a six-tab analytics workspace (Overview, Revenue, Ad Units, Mediation, Problems, Suggestions) with a dark, dashboard-style design system, responsive grids, loading states and inline error handling.
- **Auth flow** — Google Identity Services token client with the `admob.readonly` scope, no backend token exchange, credentials optionally remembered in `localStorage`.
- **API integration** — custom client for the AdMob `networkReport` and `mediationReport` generate endpoints, including tolerant response parsing (wrapped objects, arrays and NDJSON), partial-failure handling, and date-range driven re-fetching.
- **Data pipeline** — KPI computation (eCPM, fill rate, CTR, ARPDAU approximation), revenue normalization between network and mediation reports, and mediation/waterfall derivation.
- **Diagnostics engine** — fill-rate thresholds, per-unit problem detection with estimated revenue impact, and a ranked set of actionable optimization suggestions.
- **Visualization** — 12+ Chart.js charts with a destroy-and-recreate lifecycle to avoid canvas leaks on re-render.
- **Demo mode** — deterministic sample data that exercises every tab for portfolio reviewers.

## Screenshots

Demo mode — no account or credentials required:

<p align="center">
  <img src="docs/screenshots/dashboard-overview.png" alt="Dashboard overview with KPIs and revenue charts" width="420">
  <img src="docs/screenshots/dashboard-suggestions.png" alt="Prioritized optimization suggestions tab" width="420">
</p>

## Features

| Feature | Description |
| --- | --- |
| **Live AdMob reporting** | Fetches daily revenue, impressions, clicks and match rate directly from the AdMob API. |
| **Google OAuth 2.0** | Reader-only access using Google Identity Services — no client secret needed in the browser. |
| **Revenue analytics** | Revenue trend, eCPM trend, impressions vs. clicks, and ad-type breakdown. |
| **Ad unit table** | Per-unit revenue, eCPM, fill rate, CTR and health status with sortable insights. |
| **Mediation insights** | Revenue share by network, eCPM comparison, fill rate, latency, and a waterfall order view. |
| **Problem detection** | Low-fill ad units flagged as warning/critical with an estimated revenue-loss impact. |
| **Optimization suggestions** | Prioritized, step-by-step action items to improve fill rate and eCPM. |
| **Date range control** | Any custom start/end date, persisted between sessions. |
| **AI insight panel** | Attempts an AI summary via the Anthropic Messages API and falls back to a built-in rule-based insight when unavailable. |
| **Demo mode** | One click to load realistic sample data — zero setup. |
| **Zero dependencies** | One hand-written CSS file, one vanilla JS file, Chart.js from CDN. No npm, no bundler, no backend. |

## Tech Stack & Tools

| Layer | Technology | Purpose |
| --- | --- | --- |
| Markup | **HTML5** | App shell, six-tab layout, semantic structure |
| Styling | **CSS3** (custom design system) | CSS variables, gradients, responsive grids, animations |
| Logic | **Vanilla JavaScript** (ES2017+) | Auth, API client, data pipeline, diagnostics, renderers |
| Charts | **Chart.js 4.4.1** (CDN) | Line, bar, doughnut and comparison charts |
| Auth | **Google Identity Services** | OAuth 2.0 token client (`admob.readonly`) |
| Data source | **Google AdMob API v1** | `networkReport:generate`, `mediationReport:generate` |
| Persistence | **Browser `localStorage`** | Optional credential and date-range persistence |
| AI | **Anthropic Messages API** (optional) | Insight summary, with graceful rule-based fallback |
| Tooling | **Git, GitHub CLI, Python 3 `http.server` / VS Code Live Server** | Version control and local development |

No frameworks, no build step, no npm install — open the page and it runs.

## Architecture

Everything runs client-side. The browser holds the OAuth access token in memory, sends it as a bearer token to the AdMob API, and renders the returned report rows — no intermediate server ever sees your credentials.

```mermaid
flowchart LR
    U[User / Browser] -->|"Publisher ID + Client ID"| AUTH[Google Identity Services<br/>OAuth 2.0 token client]
    AUTH -->|"access token<br/>admob.readonly"| API[Google AdMob API v1]
    API -->|"network + mediation<br/>JSON report rows"| PIPE[Data Pipeline]
    PIPE --> KPI[KPI Engine]
    PIPE --> MED[Mediation & Waterfall Builder]
    PIPE --> DIAG[Diagnostics Engine]
    KPI --> RENDER[Renderers]
    MED --> RENDER
    DIAG -->|"problems + suggestions"| RENDER
    RENDER -->|"Chart.js + DOM"| UI[Six-Tab Dashboard UI]
    UI -->|"optional AI insight"| AI[Anthropic Messages API]
    AI -.->|"fallback: rule-based summary"| UI
```

**Data flow**

1. `connectAdMob()` validates inputs, obtains a token via `getGoogleAccessToken()`, then calls `fetchLiveAdMobData()`.
2. Three reports are requested in parallel — daily trend (`DATE`), per-unit (`AD_UNIT`), and mediation (`AD_SOURCE`).
3. `parseReportRows()` tolerates inconsistent API response shapes; metric helpers convert strings to numbers.
4. Revenue is normalized between network and mediation totals, then KPIs are computed (`assets/js/app.js:185`).
5. `generateDiagnostics()` ranks low-fill units and builds problem cards plus optimization suggestions (`assets/js/app.js:432`).
6. `renderDashboard()` drives KPI cards, tables, mediation panels and all Chart.js charts (`assets/js/app.js:562`).

A deeper write-up — module map, KPI formulas, API request shapes, error handling and limitations — lives in [docs/PROJECT_DOCUMENTATION.md](docs/PROJECT_DOCUMENTATION.md).

## Project Structure

```
AdmobAnalyzer/
├── index.html                     # App shell: auth screen + six-tab dashboard
├── assets/
│   ├── css/
│   │   └── styles.css             # Design system and responsive layout
│   └── js/
│       └── app.js                 # Auth, API client, pipeline, diagnostics, renderers
├── docs/
│   └── PROJECT_DOCUMENTATION.md   # Architecture, module map, KPI formulas, roadmap
├── credentials.example.txt        # Template for local credential notes (real file is ignored)
├── CONTRIBUTORS.md
├── LICENSE                        # MIT
├── .editorconfig
└── .gitignore                     # Ignores local credential notes
```

## Getting Started

**Prerequisites:** a modern browser, Python 3 (or any static file server), a Google account with AdMob linked to a Google Cloud project.

1. **Enable the AdMob API** in [Google Cloud Console](https://console.cloud.google.com/) for your project.
2. **Create an OAuth 2.0 Client ID** (type: *Web application*) and add `http://localhost:5500` under **Authorized JavaScript origins**.
3. **Serve the app locally** (OAuth needs an `http://` origin, not `file://`):

   ```bash
   python -m http.server 5500
   ```

4. **Open** [http://localhost:5500/](http://localhost:5500/) and paste your **Publisher ID** (`pub-…`) and **OAuth Client ID**.
5. No AdMob account? Click **“Load Demo Data”** to explore every tab instantly.

## Credentials & Security

- This project uses the **browser OAuth token flow**, so a **client secret is not required** and should never be embedded.
- “Remember credentials” stores the Publisher ID / Client ID (and secret, if you choose to enter one) **only in your browser’s `localStorage`**.
- Real credential notes are kept in `Details.txt`, which is **git-ignored**. Use [credentials.example.txt](credentials.example.txt) as a template.
- If you have ever shared a client secret in plain text, **rotate it** in Google Cloud Console — the browser flow does not need it.
- The AI insight request is attempted client-side; browsers cannot safely hold an API key, so the app falls back to a built-in rule-based summary. Route it through your own secure backend if you want live AI output.

## Usage

| Action | How |
| --- | --- |
| Explore without credentials | **Load Demo Data** button on the auth screen |
| Connect a real account | Enter Publisher ID + OAuth Client ID → **Connect & Analyze** |
| Change reporting window | Use the start/end date pickers on the Overview tab |
| Review issues | **Problems** tab — ranked by estimated revenue impact |
| Get next steps | **Suggestions** tab — prioritized, step-by-step actions |
| Refresh with new dates | Changing the date range re-fetches and re-renders automatically |

## Documentation

- [docs/PROJECT_DOCUMENTATION.md](docs/PROJECT_DOCUMENTATION.md) — architecture, module map, API request shapes, KPI formulas, diagnostics thresholds, security model and roadmap.

## Author

**Syed Muhammad Hamza**
- Email: [m.hamza.aiexpert@gmail.com](mailto:m.hamza.aiexpert@gmail.com)

## License

Released under the [MIT License](LICENSE). © 2026 Syed Muhammad Hamza.
