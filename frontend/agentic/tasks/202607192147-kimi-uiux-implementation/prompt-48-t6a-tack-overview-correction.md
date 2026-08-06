# T6-A correction：消除 `/tack` useMemo 依赖 warning + 修正报告文件清单

Model/task: continue the same Kimi K3 session for T6-A only.

Codex audit result: implementation and tests are directionally correct, but two issues must be corrected before acceptance.

## Required branch

`feat/202607192147-kimi-uiux-lane-c-t6a-tack-overview`

Verify branch before editing. Do not switch to `main`.

## Write scope

You may edit only:

- `src/app/(dashboard)/tack/page.tsx`
- `src/__tests__/tack/overview-page.test.tsx` only if strictly required by the page correction
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6a-tack-overview.md`

Do not edit `StatTile.tsx` or `stat-tile.test.tsx` in this correction unless a compile error proves it is necessary.

## Issue 1: `/tack/page.tsx` still emits exhaustive-deps warnings

Codex reran `npm run check`; it passed, but `next lint` still reported these `/tack/page.tsx` warnings:

- `tools` logical expression could make the dependencies of `useMemo` change on every render.
- `skills` logical expression could make dependencies change.
- `memories` logical expression could make dependencies change.
- `hooks` logical expression could make dependencies change.

These were pre-existing patterns, but this batch touches the same page and added new memo dependencies. Fix them now instead of carrying them forward.

Recommended root fix:

- Wrap derived arrays in `useMemo`, with stable dependencies on query `.data`, not the fallback `[]` expression:
  - `tools`
  - `skills`
  - `freeform`
  - `workflows`
  - `memories`
  - `hooks`
- Keep behavior unchanged.
- Do not suppress ESLint.
- Keep query-state aggregation, error strip, deep links, loading, and `formatDate` behavior intact.

Acceptance for this issue:

- `npm run lint` must no longer report any warning for `src/app/(dashboard)/tack/page.tsx`.
- Existing unrelated warnings elsewhere may remain.

## Issue 2: report file list/wording is inaccurate

The report currently says `commands.md` and `prompt-47` are "任务开始前已存在" / "非本批产物". That is inaccurate:

- `commands.md` was updated by Codex for audit logging.
- `prompt-47-t6a-tack-overview.md` is a T6-A orchestration artifact.
- The report itself is a T6-A artifact.

Correct the report so "变更文件" includes:

- `src/app/(dashboard)/tack/page.tsx`
- `src/components/viz/StatTile.tsx`
- `src/__tests__/tack/overview-page.test.tsx`
- `src/__tests__/viz/stat-tile.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/prompt-47-t6a-tack-overview.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6a-tack-overview.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/commands.md` as Codex-maintained audit log, if present in git status

Do not claim you personally edited `commands.md` if you did not. Say it is Codex-maintained.

## Required self-checks

Run and report:

1. `git diff --check`
2. `npm run test -- src/__tests__/tack/overview-page.test.tsx src/__tests__/viz/stat-tile.test.tsx`
3. `npm run test -- src/__tests__/tack`
4. `npm run typecheck`
5. `npm run lint` and explicitly state whether `/tack/page.tsx` has zero warnings
6. `npm run check`

Stop after correction. Do not commit, push, deploy, start/stop services, touch `:3000`, edit messages, edit T6-B/C/H files, or use subagents.
