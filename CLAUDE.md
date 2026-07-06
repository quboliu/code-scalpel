# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Next.js dev server (:3000)
npm run build        # Production build (standalone output)
npm run lint         # ESLint (next lint)
npm run typecheck    # tsc --noEmit (must pass before commit)
npm run test         # Vitest run (108 files, jsdom)
npm run test:watch   # Vitest watch mode
npm run check        # lint + typecheck + test combined
npm run gen:api      # Regenerate OpenAPI types from openapi/openapi.yaml → src/lib/api-types.gen.ts
```

Run a single test file: `npx vitest run src/__tests__/path/to/test.ts`

## Architecture

### API Client (`src/lib/api/`)

Split into domain modules (was a 4290-line monolith):
- `_client.ts` — `ApiError`, `fetchApi`, `fetchRaw`, `fetchApiBlob`, `resolveApiBase`
- `types.ts` — all 254 shared interfaces/types
- `domains/*.ts` — 25 domain-scoped API method objects (auth, projects, graph, agent, docCreation, etc.)
- `index.ts` — barrel re-export; all existing `import { ... } from '@/lib/api'` paths resolve here

API base defaults to same-origin relative `/api/v1` (served via Caddy edge proxy at `:8000`). Override with `CS_API_URL` env var. Runtime config injected via `public/__cs-config.js` + `docker-entrypoint.sh`.

OpenAPI contract: `openapi/openapi.yaml` → codegen types in `api-types.gen.ts`. CI drift gate ensures sync. Currently covers ~6 endpoints; remaining ~304 are manual types in `types.ts` pending migration.

### Module System (`src/platform/modules/` + `src/modules/`)

8 registered modules (codesets, doc-collections, diagram-sets, skills, tack, tasks, market, workbench). Each module has:
- `manifest.ts` — static declaration (nav, routes, extensions)
- `runtime.ts` — runtime behavior (asset type registrations)

Module gate in `middleware.ts` rewrites disabled module paths to `/module-disabled`. Toggle via `NEXT_PUBLIC_ENABLED_MODULES` / `NEXT_PUBLIC_DISABLED_MODULES`.

### State Management

- **Zustand** (4 stores): `useAuthStore` (persist), `useCodyStore` (persist, 509 lines — Cody chat state), `useCodyPageContextStore`, `useFilesTopbarControlsStore`
- **React Query**: global 401 session expiry handler in `providers.tsx`, `staleTime: 60s`

### i18n

Dual-track (being unified):
- **Global**: `next-intl` cookie-based (en/zh), messages in `messages/*.json`, accessed via `useI18n()` from `src/lib/i18n.tsx`
- **Cards module**: independent locale system in `cards/lib/locales.ts` (6 languages: zh/en/ja/ko/ru/zh-TW), prop-drilled `locale.xxx` dot-access. Bridge hook `useCardsI18n.ts` exists for new code to use global `t('cards.xxx')`.

### Composer (Chat Input)

Unified `<Composer>` component (`src/components/composer/`) shared by all 5 chat surfaces (Cody, AiPanel, CodesetChat, DocAiRail, AIChat). Registry-driven — parent passes `ComposerRegistry` for `@` references and `/` commands.

### Editors

- **CodeMirror 6**: primary code viewer/editor, 13 language packs
- **Monaco**: Space CSV/Markdown, Skill editor, Draw code editor (always dynamic-imported)
- **Plate/Slate**: Space rich-text markdown editor only
- **Excalidraw**: Draw workbench whiteboard (dynamic-imported)

### Rendering/Visualization Engines

MapLibre (code map), G6 (KG graph), React Flow, Graphviz (wasm + viz-js), mermaid, d2, markmap, graphology+elkjs+d3-force (cards layout). All SSR-hostile components use `next/dynamic`.

## Key Conventions

- Almost entirely client-rendered (226 `'use client'` files). Only `layout.tsx` does server-side work (cookie/locale). RSC not yet utilized.
- All tests in `src/__tests__/` (not co-located). 68% concentrated in codesets/cards.
- Tailwind + shadcn/ui components in `src/components/ui/`. CVA for variants.
- Theme: light default, `darkMode: ['class']`. Cards has additional `dark-luxury` theme variant.
- Docker: standalone mode, `docker-entrypoint.sh` generates `__cs-config.js` for runtime env injection.
- Backend connection: same-origin via Caddy proxy (`:8000`) or direct via `CS_API_URL`.
