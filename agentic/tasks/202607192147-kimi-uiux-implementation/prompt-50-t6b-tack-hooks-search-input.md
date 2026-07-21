# Kimi K3 执行任务：T6-B Tack Hooks 页精修 + SearchInput 消费

Model/task: Kimi Code K3 implementation batch T6-B.

Read scope:
- `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6a-tack-overview.md`
- `src/app/(dashboard)/tack/hooks/page.tsx`
- `src/components/hf/SearchInput.tsx`
- `src/components/hf/ErrorState.tsx`
- `src/components/tack/Pill.tsx`
- `src/components/ui/button.tsx`
- `src/lib/utils.ts`
- `src/lib/api/domains/hooks.ts`
- `src/lib/api/types/routines.ts`
- `src/__tests__/tack/hooks-page.test.tsx`
- `src/__tests__/hf/search-input.test.tsx`
- `package.json`
- Read nearby Tack tests only if needed for test style.

Write scope:
- `src/app/(dashboard)/tack/hooks/page.tsx`
- `src/__tests__/tack/hooks-page.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6b-tack-hooks-search-input.md`
- `src/components/hf/SearchInput.tsx` only if a strictly necessary backward-compatible fix is discovered.
- `src/__tests__/hf/search-input.test.tsx` only if `SearchInput.tsx` is changed.

Forbidden:
- Do not edit `messages/*.json`; use the page's existing zh/en inline style or existing `t()` keys.
- Do not edit other Tack pages, T6-C/D/E/F/G/H files, Donut, StatTile, OpenAPI/generated types, package/lockfile, backend, Docker, deployment files, or commands.md.
- Do not commit, push, deploy, start/stop services, touch port `:3000`, or use subagents.
- Do not create a second SearchInput component. `src/components/hf/SearchInput.tsx` already exists and has tests; this batch consumes it.

Branch/context:
- Current branch: `feat/202607192147-kimi-uiux-lane-c-t6b-tack-hooks-search-input`.
- Integration base: `258f8afc484cd34db188213b9238a08e61fca08e`.
- `main` and `origin/main` must remain untouched.

Source facts already verified by Codex:
- `src/components/hf/SearchInput.tsx` exists. Props: `value`, `onChange(value)`, required `'aria-label'`, required `clearLabel`, optional `placeholder`, `onClear`, `disabled`, `className`.
- `src/__tests__/hf/search-input.test.tsx` already has 9 basic SearchInput tests.
- `src/app/(dashboard)/tack/hooks/page.tsx` currently:
  - uses a hand-written `<input type="search">`;
  - has only a colored dot for enabled/disabled row state;
  - renders `last_triggered_at.slice(0, 19)`;
  - on toggle error only shows toast, no row inline failure/retry;
  - always renders `filtered.map(...)`;
  - already has query-level `ErrorState` from T1-D and row-level pending by `toggleMutation.variables?.id`.
- `react-virtuoso` is installed in `package.json`.
- `Hook` type is generated alias in `src/lib/api/types/routines.ts`.

Implement T6-B / P29 #3—#7:

1. **P29 #3 状态文字化 + `aria-pressed`**
   - Add a clear status filter/facet row: all / enabled / disabled.
   - Use existing `src/components/tack/Pill.tsx` if it fits; it already exposes `aria-pressed`.
   - Row status must also be textual, not only a color dot. Use a compact badge such as `Enabled`/`Disabled` (zh: `已启用`/`已停用`) with the visual dot as decorative `aria-hidden`.
   - Counts should remain accurate after search/filter.

2. **P29 #4 `formatDate`**
   - Replace `last_triggered_at.slice(0, 19)` with `formatDate(hook.last_triggered_at, locale)` when present.
   - Keep `never`/`从未` for null.
   - Do not use `toLocaleString()` or raw slice formatting in the page.

3. **P29 #5 consume shared `SearchInput`**
   - Replace the hand-written search input with `SearchInput`.
   - Provide localized `aria-label`, `placeholder`, and required `clearLabel`.
   - Preserve existing search semantics across `event_type`, `target`, `target_id`, and `filter`.

4. **P29 #6 row inline toggle failure + retry**
   - If toggling a hook fails, show an inline row-scoped error strip for that same row, with safe error message via `ErrorState variant="inline"` or an equivalent accessible inline alert.
   - The retry action must retry toggling that same hook.
   - Do not hide the row or convert the whole page to an error state.
   - A successful toggle must clear that row's inline error.
   - Keep toast success/error behavior if useful, but toast alone is not sufficient.

5. **P29 #7 virtualization threshold**
   - If `filtered.length <= 100`, render rows via normal map.
   - If `filtered.length > 100`, render rows via `Virtuoso` from `react-virtuoso`.
   - Keep accessible row content identical between normal and virtualized branches.
   - Tests may mock `react-virtuoso` deterministically.

Tests:
- Extend `src/__tests__/tack/hooks-page.test.tsx` to cover:
  - `SearchInput` is consumed: searchbox role/name, placeholder, clear button, and filtering still works.
  - status facets use `aria-pressed` and filter enabled/disabled rows.
  - row status text is visible for enabled and disabled hooks.
  - `formatDate` path is used for `last_triggered_at` (mock if needed for deterministic text).
  - toggle failure shows row inline alert with retry, and retry calls the same hook update again.
  - normal branch renders without Virtuoso for 100 or fewer filtered hooks.
  - virtualized branch uses Virtuoso for more than 100 filtered hooks.
- Keep existing two tests passing.
- Only edit `SearchInput` tests if you change the component.

Self-check commands:
- `git status --short --branch`
- `git diff --check`
- `npm run test -- src/__tests__/tack/hooks-page.test.tsx src/__tests__/hf/search-input.test.tsx`
- `npm run test -- src/__tests__/tack`
- `npm run typecheck`
- `npm run lint`
- `npm run check`

Report:
- Write `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6b-tack-hooks-search-input.md`.
- Include:
  - changed files and whether each was Kimi-authored or Codex prompt/report/log;
  - mapping for P29 #3—#7;
  - explicit note that `SearchInput` pre-existed and was consumed, not newly created;
  - self-check results;
  - non-goals: no messages edit, no other Tack pages, no T6-C/D/E/F/G/H, no deploy, no main.

Stop boundary:
- Stop after T6-B only. Do not begin T6-C.
