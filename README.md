# Sentinel

**Every backup, every threat, one glance.**

A cyber-resilience console: 500 workloads, 100,000 backup jobs, 4 regions, one calm screen. Includes **Ask Sentinel**, a natural-language query bar that turns "failed backups in Mumbai last 7 days" into a validated filter on the jobs table.

- Live: https://sentinel-vishwajeet.vercel.app (placeholder)
- Code: https://github.com/Vishwazeer/sentinel

## Features

- **Overview**: KPI cards that count up once (7-day success rate with delta, SLA compliance rings per policy, protected TB by region, open anomalies by severity), a hand-built SVG 30-day trend chart (pointer and arrow-key readout, hidden data table for screen readers), region health, top-5 at-risk workloads.
- **Backup jobs**: 100,000 rows, virtualized with TanStack Virtual; sort, multi-select facets with live counts, time range, search. All filters live in the URL.
- **Workload drawer** (`?workload=wl-0042`, deep-linkable): snapshot timeline, SLA policy with RPO headroom, anomalies, cursor-paginated job history, **Run backup now** with an optimistic Apollo update and toast (blocked server-side while a critical anomaly is open, which rolls the optimistic state back).
- **Anomalies**: timeline grouped by severity with a detail side panel and triage actions.
- **Settings**: dark (default) / light theme, comfortable / compact density, shortcut list.
- **Ask Sentinel**: suggested prompts, streaming-style answer, removable filter chips, undo, a clear "did not understand" state, and a "View generated GraphQL" disclosure.
- App shell with sidebar and top bar, `/` to focus search, `Ctrl/⌘ K` command palette, `g o / g j / g a / g s` navigation, skeletons, empty and error states, per-panel error boundaries with retry, branded first-load screen, SVG favicon, generated Open Graph image.

## Tech stack

Next.js 15 (App Router) · React 19 · TypeScript (strict) · GraphQL Yoga · Apollo Client 3 · GraphQL Codegen (typed hooks committed) · TanStack Virtual · Zod · Radix Dialog · CSS Modules · Vitest + React Testing Library · Playwright · ESLint · GitHub Actions.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Pages and components/ui] --> Apollo[Apollo Client + typed hooks]
    UI --> Table[Jobs table: 100k rows generated client-side]
    Ask[Ask Sentinel bar] -->|POST /api/ask| AskRoute
    Ask -->|validated filter to URL| Table
  end
  subgraph Next.js server
    Apollo -->|/api/graphql| Yoga[GraphQL Yoga]
    Yoga --> Model[Read model + in-memory write log]
    AskRoute[/api/ask/] --> LLM{GROQ or GEMINI key?}
    LLM -->|yes| Provider[LLM JSON] --> Zod[Zod validation]
    LLM -->|no or invalid| Rules[Rule-based parser] --> Zod
  end
  Seed[(Seeded PRNG dataset)] --> Model
  Seed --> Table
```

The dataset is generated from a fixed-seed PRNG (`lib/data/dataset.ts`) relative to a pinned reference clock, so the server, the browser and the tests see the same universe. The jobs table generates its 100k rows in the browser; the GraphQL API serves the same jobs with keyset cursor pagination.

## Design library note

`app/tokens.css` and `components/ui/*` mirror the **Prism UI** package (the family design system). They will be swapped for `@prism/ui` once it is published to npm. Components use only the token CSS variables.

## Running

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # Vitest unit + component tests
npm run typecheck
npm run build
npm run e2e        # Playwright (builds are served with next start)
npm run codegen    # only after editing lib/graphql/typeDefs.ts or operations.graphql
```

No environment variables are required. Optional: `GROQ_API_KEY` or `GEMINI_API_KEY` (see `.env.example`).

## How I used AI

AI drafted most of the code (data generator, resolvers, components, tests) from a written brief; I set the architecture, the token system and the acceptance criteria, then reviewed and tested. Ask Sentinel itself treats the model as untrusted: its JSON is validated with Zod against the schema enums, and the deterministic parser is both the default and the fallback. Details in [AI_WORKFLOW.md](./AI_WORKFLOW.md).

## Numbers

| Metric | Value |
| --- | --- |
| Rows in the jobs table | 100,000 |
| Filter + sort over 100k rows | shown live in the table header; [measure] |
| Scroll frame rate on the jobs table | [measure] |
| Lighthouse performance / accessibility | [measure] / [measure] |
| First Load JS, `/jobs` | 155 kB |
| Unit and component tests | 42 passing |
