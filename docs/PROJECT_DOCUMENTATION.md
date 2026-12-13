# AdMob Analytics Pro — Project Documentation

> Author: **Syed Muhammad Hamza** · Email: m.hamza.aiexpert@gmail.com
> Version: 1.0 · Status: working prototype

This document describes how the dashboard is built, how data flows through it, what each module is responsible for, and what the known limitations are. It complements the high-level [README](../README.md).

---

## 1. Goals

The project answers one question for an AdMob publisher: **“Where is my revenue leaking, and what should I fix first?”**

Design constraints that shaped the build:

| Constraint | Consequence |
| --- | --- |
| Must run with no backend | OAuth token flow runs fully in the browser; no secrets on a server |
| Must be easy to demo on a portfolio | Demo mode with realistic sample data |
| Must not depend on npm/build tooling | Vanilla JS + a single CSS file; Chart.js and Google Identity loaded from CDN |
| Must tolerate an evolving API | Defensive parsing of report responses and partial-failure handling |

---

## 2. High-Level Architecture

```mermaid
flowchart TD
    subgraph Browser
        UI[UI Layer<br/>index.html + renderers]
        AUTH[Auth Module<br/>Google Identity Services]
        CLIENT[API Client<br/>callAdMobReport]
        PARSE[Parser & Helpers<br/>parseReportRows / metrics]
        PIPE[Data Pipeline<br/>fetchLiveAdMobData]
        KPI[KPI Computation]
        DIAG[Diagnostics Engine]
        DEMO[Demo Data Generator]
        STORE[localStorage<br/>optional credentials + dates]
        CHARTS[Chart.js Renderers]
    end

    AUTH -->|access token| CLIENT
    Google[(Google AdMob API v1)] --> CLIENT
    CLIENT --> PARSE --> PIPE
    PIPE --> KPI
    PIPE --> DIAG
    DEMO --> PIPE
    STORE <--> AUTH
    STORE <--> PIPE
    KPI --> CHARTS
    DIAG --> UI
    CHARTS --> UI
    PIPE --> UI
```

The application is a single page with two screens — an **auth screen** and the **dashboard** — controlled by toggling `display`. No routing, no framework, no state library.

---

## 3. Module Map

All logic lives in [`assets/js/app.js`](../assets/js/app.js); layout and styles live in [`index.html`](../index.html) and [`assets/css/styles.css`](../assets/css/styles.css).

### 3.1 Authentication & session

| Function | Location | Responsibility |
| --- | --- | --- |
| `getGoogleAccessToken(clientId)` | `app.js:67` | Initializes a Google Identity Services token client with the `admob.readonly` scope and resolves an access token via the consent popup. |
| `connectAdMob()` | `app.js:23` | Validates Publisher ID / Client ID, optionally persists them, runs the OAuth flow, fetches data and triggers the first render. |
| `loadSavedCredentials()` | `app.js:105` | Restores Publisher ID, Client ID, secret (if saved) and date range from `localStorage` on load. |
| `saveAdMobCredentials()` / `clearAdMobCredentials()` | `app.js:124` / `app.js:137` | “Remember credentials” support. |
| `ensureValidDateRange()` | `app.js:146` | Defaults to the last 30 days (ending yesterday) when no range is set. |
| `onDashboardDateRangeChange()` | `app.js:161` | Persists the new range and re-fetches data. |

The access token is held **in memory only** (`oauthAccessToken`); it is never written to storage.

### 3.2 API client

| Function | Location | Responsibility |
| --- | --- | --- |
| `fetchLiveAdMobData()` | `app.js:185` | Issues three report requests in parallel, then builds the unified summary object. |
| `callAdMobReport()` | `app.js:301` | Low-level POST to `https://admob.googleapis.com/v1/accounts/{pubId}/{network|mediation}Report:generate` with a bearer token. Supports an `allowFail` flag so mediation report failures degrade gracefully. |
| `buildDateRange()` | `app.js:96` | Converts `YYYY-MM-DD` strings into the API’s `{ year, month, day }` structure. |

**Requests issued**

| Report | Dimensions | Metrics |
| --- | --- | --- |
| Network (trend) | `DATE` | `ESTIMATED_EARNINGS`, `IMPRESSIONS`, `CLICKS`, `MATCH_RATE` |
| Network (units) | `AD_UNIT` | `ESTIMATED_EARNINGS`, `IMPRESSIONS`, `CLICKS`, `MATCH_RATE` |
| Mediation (sources) | `AD_SOURCE` | `ESTIMATED_EARNINGS`, `IMPRESSIONS`, `MATCH_RATE` |

### 3.3 Parsing helpers

| Function | Location | Responsibility |
| --- | --- | --- |
| `parseReportRows()` | `app.js:323` | Normalizes three possible response shapes: `{ rows: [{ row }] }`, a raw array, or newline-delimited JSON. |
| `parseDateValue()` | `app.js:353` | Formats API date objects (e.g. `{ year, month, day }`) into display strings. |
| `getDimensionText()` / `getMetricNumber()` | `app.js:372` / `app.js:381` | Safe accessors that tolerate missing or string-typed values. |
| `roundCurrency()` / `scaleValuesToTarget()` | `app.js:394` / `app.js:398` | Rounds money values and rescales series when network and mediation totals disagree. |

### 3.4 Data pipeline & KPIs

`fetchLiveAdMobData()` produces one summary object consumed by every renderer:

```text
summary = {
  pubId, labels, revenue[], ecpm[], imps[], clicks[],
  totalRevenue, avgEcpm, totalImps, totalClicks, fillRate, arpdau,
  adUnits[], mediation: { networks[], waterfall[] },
  problems[], suggestions[]
}
```

**KPI formulas**

| KPI | Formula |
| --- | --- |
| eCPM | `earnings / impressions * 1000` |
| Fill rate | `MATCH_RATE * 100` |
| CTR | `clicks / impressions * 100` |
| Average eCPM | `totalRevenue / totalImps * 1000` |
| ARPDAU (approximation) | `totalRevenue / activeDays` |

**Normalization:** when a mediation report is available and its revenue total differs from the network report total, daily and per-unit revenue series are rescaled (`scaleValuesToTarget`) so every view agrees on the same total.

### 3.5 Diagnostics engine

`generateDiagnostics()` (`app.js:432`) sorts ad units by fill rate and flags the worst three:

| Fill rate | Level |
| --- | --- |
| `< 55%` | Critical |
| `55%–70%` | Warning |
| `≥ 70%` | Healthy (not flagged) |

Each problem includes a description and an estimated revenue impact. Three baseline optimization suggestions (competition, floor tuning, creative/placement timing) are always produced; demo mode supplies a richer six-item set.

### 3.6 Rendering layer

| Function | Location | Responsibility |
| --- | --- | --- |
| `renderDashboard()` | `app.js:562` | Orchestrates all sections and chart rendering. |
| `renderKPIs()` / `renderRevKPIs()` / `renderMedKPIs()` | `app.js:582` / `app.js:601` / `app.js:617` | KPI cards per tab. |
| `renderCharts()` | `app.js:651` | Creates every Chart.js instance. |
| `destroyChart()` | `app.js:649` | Destroys previous instances before re-rendering to prevent canvas leaks. |
| `renderAdUnitsTable()` | `app.js:756` | Ad unit performance table. |
| `renderMediation()` | `app.js:774` | Network shares, waterfall order. |
| `renderProblems()` / `renderSuggestions()` | `app.js:798` / `app.js:813` | Problem and suggestion cards. |
| `showTab()` | `app.js:14` | Tab switching. |

### 3.7 Demo mode

`loadDemoData()` and `generateDemoData()` (`app.js:488` / `app.js:497`) create 30 days of plausible revenue/eCPM/impressions/clicks series plus six ad units, five mediation networks and a full problem/suggestion set. This lets reviewers exercise every tab without credentials.

### 3.8 AI insight panel

`runAIAnalysis()` (`app.js:829`) attempts a client-side request to the Anthropic Messages API. Because browsers cannot safely hold an API key, the request will usually fail; the `catch` block then renders a built-in, data-driven summary. To enable real AI output, proxy the request through a backend that injects the key server-side.

---

## 4. UI Layer

- **Tabs:** Overview, Revenue, Ad Units, Mediation, Problems, Suggestions.
- **Design system:** CSS custom properties in `:root` (backgrounds, borders, text tiers, accent palette), gradient accents, pulsing status dot, shared card/table/badge components.
- **Responsive behavior:** `.grid-2` / `.grid-3` collapse to a single column below 900px; the nav scrolls horizontally; long tables scroll inside `.table-wrap`.
- **Feedback:** full-screen loading overlay with stage text, inline error panel on the auth card, skeleton-like spinners in buttons.

---

## 5. Security Model

| Aspect | Implementation |
| --- | --- |
| OAuth scope | Read-only: `https://www.googleapis.com/auth/admob.readonly` |
| Token storage | In-memory only |
| Credential persistence | Opt-in via `localStorage` (browser-local) |
| Client secret | Not required by the browser flow; should be left blank |
| Repository hygiene | Real credential notes live in `Details.txt`, which is git-ignored; a placeholder template is committed |
| Third-party calls | Only Google Identity, AdMob API, Chart.js CDN and (optionally) Anthropic |

**Recommendation:** never commit a client secret. If one has been shared in plain text, rotate it in Google Cloud Console.

---

## 6. Error Handling

- Input validation for Publisher ID (`pub-…`) and Client ID (`….apps.googleusercontent.com`) before any network call.
- OAuth failures surface the error code and the current origin (the most common misconfiguration is a missing authorized JavaScript origin).
- `401/403` from AdMob maps to a clear “enable the API / check scope” message.
- The mediation report is allowed to fail without breaking the dashboard (`allowFail`), falling back to a single “Google AdMob” network derived from the network report.
- Empty trend data raises an explicit “no rows for this range” error.

---

## 7. Limitations & Future Work

- **Mediation latency** is not exposed by the API used here; the live view shows `0` and the demo uses illustrative values.
- **AI panel** falls back to rule-based text because of the browser-key constraint; a small proxy would enable live AI output.
- **Diagnostics** are rule-based, not ML-based; thresholds could become configurable per format.
- **Possible roadmap:** compare two date ranges, CSV export, per-country breakdown, server-side token exchange, automated threshold tuning, saved custom dashboards.

---

## 8. Quality Checks Performed

- JavaScript syntax validated with `node --check`.
- Single-file prototype split into `index.html` + `assets/` without behavioral changes.
- Demo mode reviewed across all six tabs (no credentials required).
- Repository prepared with `.gitignore` so credential notes never reach Git history.

---

© 2026 **Syed Muhammad Hamza** — m.hamza.aiexpert@gmail.com
