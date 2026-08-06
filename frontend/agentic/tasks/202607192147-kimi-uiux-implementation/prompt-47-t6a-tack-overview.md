# Kimi K3 执行任务：T6-A Tack Overview 总览页精修

Model/task: use Kimi Code K3 to implement T6-A only. The user wants K3 to lead page-level refinement; Codex will audit, test, commit, push, and merge only after verification.

## Repository and branch

Worktree:

`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`

Required branch:

`feat/202607192147-kimi-uiux-lane-c-t6a-tack-overview`

Before editing, verify this exact branch. Do not switch to `main`.

## Plan source

Implement only T6-A from `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md`:

- P28 full set for `/tack`.
- Files: `src/app/(dashboard)/tack/page.tsx`, `src/components/viz/StatTile.tsx`.
- Behavior:
  1. KPI and recent-change strategy entries must deep-link to `/tack/skills?mode=strategy`, not `/tack/workflows`.
  2. `StatTile` gains a `loading` prop and renders a skeleton state without lying with `0`/`—` as final data.
  3. Query failure must surface as a page-top information/error strip with retry. Do not silently coerce failed queries to empty arrays with no user-facing signal.
  4. Recent-change timestamps must use `formatDate` from `src/lib/utils.ts`, not raw `new Date(...).toLocaleString()`.
  5. KPI grid keeps responsive density and links feature flags to `/tack/llm#flags` for T6-C compatibility.
  6. Donut accessibility improvement is already done in T1-A; this page should keep consuming `Donut`, not modify it.

## Read scope

Read only these paths unless a compile/test error requires a minimal related read:

- `src/app/(dashboard)/tack/page.tsx`
- `src/components/viz/StatTile.tsx`
- `src/components/viz/BarRow.tsx`
- `src/components/viz/Donut.tsx`
- `src/components/viz/theme.ts`
- `src/components/hf/ErrorState.tsx`
- `src/components/hf/PageHeader.tsx`
- `src/components/ui/button.tsx`
- `src/lib/utils.ts`
- `src/lib/i18n.tsx`
- `src/lib/api/domains/agent.ts`
- `src/lib/api/domains/hooks.ts`
- `src/lib/api/types/agent.ts`
- `src/lib/api/types/routines.ts`
- `src/lib/api-types.gen.ts` only for exact type snippets if TypeScript needs it
- existing tests under `src/__tests__/tack/**`, `src/__tests__/viz/**`, `src/__tests__/tasks/**` for patterns

You may use `rg` over `src` for exact symbol checks.

## Write scope

You may edit/create only:

- `src/app/(dashboard)/tack/page.tsx`
- `src/components/viz/StatTile.tsx`
- `src/__tests__/tack/overview-page.test.tsx` (new)
- `src/__tests__/viz/stat-tile.test.tsx` (new or existing if already present)
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6a-tack-overview.md` (new)

Do not edit `messages/*.json` in this batch. Use the page’s existing inline zh/en pattern for any new small labels.

## Explicitly forbidden

- Do not edit `src/app/(dashboard)/tack/llm/page.tsx`; T6-C owns `#flags` target behavior later.
- Do not edit `src/app/(dashboard)/tack/workflows/page.tsx`; T6-H owns redirect.
- Do not edit `src/components/viz/Donut.tsx`; T1-A already fixed P28 #6.
- Do not create `SearchInput`; T6-B owns it.
- Do not edit `messages/*.json`, package files, OpenAPI files, backend, Docker, deployment files, Studio files, or `:3000`.
- Do not commit, push, deploy, start/stop services, touch Docker, or use subagents/delegation.

## Current source facts from Codex audit

- `src/app/(dashboard)/tack/page.tsx` currently has five independent `useQuery` calls:
  - `api.agent.listTools()`
  - `api.agent.listSkills()`
  - `api.agent.listAllMemories()`
  - `api.agent.getConfig()`
  - `api.hooks.list()`
- Current page turns failed query data into empty arrays / undefined config with no visible error.
- Current strategy metric links to `/tack/workflows`; recent strategy entries also link to `/tack/workflows`.
- Current timestamps use `new Date(entry.at).toLocaleString()`.
- `src/components/viz/StatTile.tsx` currently supports `label/value/icon/tone/hint/spark/sparkColor/href/testId` but no `loading`.
- `src/lib/utils.ts` exports `formatDate(dateString, locale)`.
- `ErrorState` supports `variant="inline"` and retry button via `onRetry`.
- Existing Tack tests use `QueryClientProvider` with `retry: false` and mock `@/lib/api` / `@/lib/i18n`.

## Required implementation details

1. Define a small query-state aggregation on the page:
   - `isAnyLoading` for the initial/skeleton state.
   - `failedQueries` with user-readable labels and `refetch`.
   - If any query has `isError`, render a top strip/inline alert before content. The strip must include:
     - localized title/description via inline zh/en;
     - safe error message if available;
     - a retry action that calls `refetch()` for every failed query.
   - If some successful/cached data still exists, keep the page content visible under the strip.
2. Pass `loading` to `StatTile` while the relevant query is initially loading.
   - Tools tile loading from tools query.
   - Skills/freeform and workflows tiles loading from skills query.
   - Memory tile loading from memory query.
   - Hooks tile loading from hooks query.
   - Feature flags tile loading from config query.
3. `StatTile loading` behavior:
   - Preserve card size/layout.
   - Render non-annoying skeleton blocks with `aria-busy="true"` and a stable `data-testid` path for tests.
   - Do not make the skeleton link misleadingly clickable unless you keep navigation intentionally; recommended: keep href wrapper but skeleton must still communicate busy.
4. Strategy routing:
   - Workflows KPI href: `/tack/skills?mode=strategy`.
   - Recent changes for `skill.execution_mode === 'strategy'`: `/tack/skills?mode=strategy`.
   - Do not rely on `/tack/workflows` for this batch.
5. Feature flags:
   - Feature flags KPI href: `/tack/llm#flags`.
   - Keep count logic unchanged.
6. Recent-change dates:
   - Use `formatDate(entry.at, locale)`.
   - Keep sorting by absolute date timestamp.

## Required tests

Add or update tests to prove:

1. `/tack` shows a retryable top alert when one query fails and retry calls that failed query’s `refetch`/API function again.
2. Successful/cached sections remain visible when one query fails.
3. Strategy KPI and recent strategy entry both link to `/tack/skills?mode=strategy`.
4. Feature flags KPI links to `/tack/llm#flags`.
5. Recent-change timestamp uses mocked/stable `formatDate` output, not raw browser locale output.
6. `StatTile loading` renders a busy skeleton and does not render the final value/hint while loading.

Use deterministic mocks. Avoid depending on system locale/timezone for assertions.

## Required self-checks

Run and report:

1. `git status --short --branch`
2. `git diff --check`
3. `npm run test -- src/__tests__/tack/overview-page.test.tsx src/__tests__/viz/stat-tile.test.tsx`
4. `npm run test -- src/__tests__/tack`
5. `npm run typecheck`
6. `npm run check`
7. `npm run build`
8. Placeholder scan over changed files:
   - `rg -n "TODO|TBD|PLACEHOLDER|待补|同上|略|后续再说" <changed files> || true`

## Report requirements

Create `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6a-tack-overview.md` with:

- final changed files;
- implemented P28 item mapping #1—#6;
- test/command results;
- explicit non-goals kept out of scope (T6-B SearchInput, T6-C LLM flags section target, T6-H workflows redirect, Donut);
- any remaining risk.

Stop after T6-A. Do not begin T6-B or later.
