Model/task: resume the same Kimi K3 session for T6-B correction only.

Read scope:
- `src/app/(dashboard)/tack/hooks/page.tsx`
- `src/__tests__/tack/hooks-page.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6b-tack-hooks-search-input.md`

Write scope:
- `src/app/(dashboard)/tack/hooks/page.tsx`
- `src/__tests__/tack/hooks-page.test.tsx` only if needed to pin the correction
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6b-tack-hooks-search-input.md`

Forbidden:
- Do not edit SearchInput, messages, other Tack pages, commands.md, package/lockfile, generated types, backend, Docker, deployment files.
- Do not commit, push, deploy, start/stop services, touch port 3000, or use subagents.

Defect found by Codex audit:
- In the normal `filtered.length <= VIRTUALIZATION_THRESHOLD` branch, the current implementation wraps each rendered row as:
  `<div key={hook.id}>{renderHookRow(hook)}</div>`.
- `HookRow` root has `last:border-0`. Because each HookRow is now the only child of its wrapper, every row can match `last:*` relative to the wrapper and lose the intended row divider.
- The original direct map semantics should be preserved: HookRow roots should be direct siblings under the rounded border container so `last:border-0` applies only to the final row.

Required correction:
1. Remove the extra DOM wrapper in the normal map branch.
2. Keep React keys valid without adding a real DOM wrapper. Acceptable options:
   - make `renderHookRow` accept/forward `key` via direct inline mapping, or
   - use `<Fragment key={hook.id}>{renderHookRow(hook)}</Fragment>` with no DOM wrapper.
3. If you choose Fragment, import it from React cleanly.
4. Do not alter P29 behavior.
5. If practical, add/adjust one lightweight test that would catch accidental extra wrappers or divider loss. If not practical without brittle class assertions, state why in the report and rely on code audit.
6. Update the report with a short “Codex correction” note: extra wrapper removed to preserve row divider semantics; self-check commands rerun.

Self-check:
- `git diff --check`
- `npm run test -- src/__tests__/tack/hooks-page.test.tsx src/__tests__/hf/search-input.test.tsx`
- `npm run test -- src/__tests__/tack`
- `npm run typecheck`

Stop boundary:
- Stop after this correction. Do not begin T6-C.
