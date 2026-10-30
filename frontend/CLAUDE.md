# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Next.js dev server (:3000)
npm run build        # Production build (standalone output)
npm run lint         # ESLint (next lint)
npm run typecheck    # tsc --noEmit (must pass before commit)
npm run test         # Vitest run (jsdom)
npm run test:watch   # Vitest watch mode
npm run check        # lint + typecheck + test combined
npm run gate         # Full pre-push gate: lint + typecheck + OpenAPI drift + test + build + studio-ST smoke（条件触发）
npm run hooks:install  # Configure Git pre-push hook to run npm run gate
npm run test:st:smoke  # studio ST 冒烟档（打真实栈，范围以 COVERAGE.md 为准）
npm run test:st        # studio ST 全量（真实 LLM；范围以 e2e/studio-st/COVERAGE.md 为准）
npm run gen:api      # Regenerate OpenAPI types from openapi/openapi.yaml → src/lib/api-types.gen.ts
```

After a fresh clone, run `npm run hooks:install`. `npm run gate` is the required pre-push quality gate; `npm run check` remains the faster local loop.

Local npm scripts are BUILD-aware: when `frontend/node_modules` is intentionally absent, they mirror source into
`${HOME}/.local/state/code-scalpel-build/projs/code-scalpel/build/frontend-workspace/` and use dependencies/output there.
Install with `make -C .. setup`; do not create an Aranya→BUILD compatibility symlink. CI and Docker, which have
local dependencies, execute the same package scripts directly. `npm run gen:api` intentionally copies its generated
type file back to the authoritative source tree.

Inside the BUILD workspace, both `node_modules/` and `.next/` are real directories. Do not replace either one with a
symlink: Next standalone builds manage paths under the project root and repeated builds must not alias an external
dependency tree.

### studio ST 系统测试纪律（强制）

`e2e/studio-st/` 是 studio 的产品能力级系统测试语料库（矩阵与运行方式见其 `COVERAGE.md`）：

- **门禁**：改动涉及 studio 相关路径（`src/components/studio|composer`、`src/lib/studio|mermaid`、`e2e/studio-st`）时，`npm run gate` 自动触发 `test:st:smoke` 冒烟档，打真实栈；**栈不可达 fail-closed 拒推**（按部署纪律先部署再推送）。逃生阀 `CS_GATE_SKIP_ST=1` 与 `--no-verify` 同规格——必须在 commit/PR 说明理由。
- **验收**：studio 功能改动交付前必须跑全量 `npm run test:st`（真实 LLM）并在交付说明里报告结果。
- **补功能先补用例**：新功能/新边界先在 `COVERAGE.md` 登记编号用例再实现；测出的缺陷立即修复，修复前用例标 🐞 预期红，修复后转绿并保留为回归钉子。

Run a single test file: `npm run test -- src/__tests__/path/to/test.ts`

## Architecture

### API Client (`src/lib/api/`)

Split into domain modules (was a 4290-line monolith):
- `_client.ts` — `ApiError`, `fetchApi`, `fetchRaw`, `fetchApiBlob`, `resolveApiBase`
- `types.ts` — hand-written shared interfaces/types that have not yet moved to generated types
- `domains/*.ts` — domain-scoped API method objects (auth, projects, graph, agent, docCreation, etc.)
- `index.ts` — barrel re-export; all existing `import { ... } from '@/lib/api'` paths resolve here

API base defaults to same-origin relative `/api/v1` (served via Caddy edge proxy at `:8000`). Override with `CS_API_URL` env var. Runtime config injected via `public/__cs-config.js` + `docker-entrypoint.sh`.

OpenAPI contract: `openapi/openapi.yaml` → codegen types in `src/lib/api-types.gen.ts`. CI drift gate ensures sync; hand-written types in `types.ts` are progressively replaced by generated types. Use the current spec and drift report for coverage, not counts copied into this document.

### Module System (`src/platform/modules/` + `src/modules/`)

9 module manifests are currently registered: codesets, doc-collections, diagram-sets, paradigms, skills, tack, tasks, market, and workbench. `workbench` is the historical module id whose live route is `/studio`. Each module has:
- `manifest.ts` — static declaration (nav, routes, extensions)
- `runtime.ts` — runtime behavior (asset type registrations)

Module gate in `middleware.ts` rewrites disabled module paths to `/module-disabled`. Toggle via `NEXT_PUBLIC_ENABLED_MODULES` / `NEXT_PUBLIC_DISABLED_MODULES`.

### State Management

- **Zustand**: cross-page stores include `useAuthStore`, `useCodyStore` (split across `src/stores/cody/`), `useCodyPageContextStore`, and `useFilesTopbarControlsStore`; `useFileBrowserStore` stays with `src/components/file-browser/`.
- **React Query**: global 401 session expiry handler in `providers.tsx`, `staleTime: 60s`

### i18n

Dual-track (being unified):
- **Global**: `next-intl` cookie-based (en/zh), messages in `messages/*.json`, accessed via `useI18n()` from `src/lib/i18n.tsx`
- **Cards module**: independent locale system in `cards/lib/locales.ts` (6 languages: zh/en/ja/ko/ru/zh-TW), prop-drilled `locale.xxx` dot-access. Bridge hook `useCardsI18n.ts` exists for new code to use global `t('cards.xxx')`.

### Composer (Chat Input)

Unified `<Composer>` component (`src/components/composer/`) is shared by Cody, Studio AI, Codeset Chat and other active chat surfaces. It is registry-driven: each parent passes a `ComposerRegistry` for `@` references and `/` commands.

### Editors

- **CodeMirror 6**: primary code viewer/editor with language-specific extensions
- **Monaco**: Space CSV/Markdown, Skill editor, Draw code editor (always dynamic-imported)
- **Plate**: Space rich-text markdown editor only (3 files: `MarkdownEditor.tsx`, `markdown-components.tsx`, `markdown.ts`)
- **Excalidraw**: Draw workbench whiteboard (dynamic-imported)

### Rendering/Visualization Engines

MapLibre (code map), G6 (KG graph), React Flow, Graphviz (wasm + viz-js), mermaid, d2, markmap, graphology+elkjs+d3-force (cards layout). All SSR-hostile components use `next/dynamic`.

## Key Conventions

- The application is client-heavy; only move work to RSC after checking browser-only editors, graph engines and runtime configuration boundaries.
- Unit/component tests live primarily in `src/__tests__/`; Playwright suites live under `e2e/`, including Studio ST and product-path regression suites.
- Tailwind + shadcn/ui components in `src/components/ui/`. CVA for variants.
- Theme: light default, `darkMode: ['class']`. Cards has additional `dark-luxury` theme variant.
- Docker: standalone mode, `docker-entrypoint.sh` generates `__cs-config.js` for runtime env injection.
- Backend connection: same-origin via Caddy proxy (`:8000`) or direct via `CS_API_URL`.

## Agent skills

### Issue tracker

Issue 与 PRD 存放在 `quboliu/code-scalpel` 的 GitHub Issues。详见 `../docs/agents/issue-tracker.md`。

### Triage labels

使用五个 canonical triage 标签：`needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human`、`wontfix`。详见 `../docs/agents/triage-labels.md`。

### Domain docs

monorepo 采用 multi-context 布局：先读根 `../CONTEXT-MAP.md` 与共享 context，再读本目录 `CONTEXT.md`。详见 `../docs/agents/domain.md`。
