# T5-C Studio 内容件精修：审计修正（K3 同 session）

Model/task: continue the same Kimi K3 session `session_8a56b6e3-2f7b-4749-9c6b-296ab4638faf` for T5-C correction only.

Read scope:
- `src/components/studio/CanvasPane.tsx`
- `src/components/studio/StudioShell.tsx`
- `src/__tests__/studio/canvas-pane-mode-tabs.test.tsx`
- `src/__tests__/studio/studio-shell-help-busy.test.tsx`
- Existing nearby studio tests only if needed for assertions.

Write scope:
- Prefer editing only:
  - `src/components/studio/CanvasPane.tsx`
  - `src/components/studio/StudioShell.tsx`
  - `src/__tests__/studio/canvas-pane-mode-tabs.test.tsx`
  - `src/__tests__/studio/studio-shell-help-busy.test.tsx`
  - `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5c-studio-content-a11y-help.md`
- Do not edit other files unless a test import/typing fix is strictly required; if so, explain exactly why in the final summary.

Forbidden:
- 不准委派 / 转包 / 启动 subagent / 要求“让 coder 实施”。本轮必须由当前 K3 自己完成。
- 不准 commit，不准 push，不准部署，不准启动/停止/重启服务，不准触碰端口 3000。
- 不准改 API、持久化、认证、路由语义、Studio abort/canWrite 流程。
- 不准扩大到下一批 T5-D；本轮只修 T5-C 审计项。

Codex audit findings to fix:

1. `CanvasPane.tsx` currently uses fixed DOM ids:
   - `studio-mode-tab-${id}`
   - `studio-canvas-tabpanel`
   This is not robust under the repository rule that render components should avoid non-unique DOM ids. The current product likely renders one `CanvasPane`, but the component should still be instance-safe.
   Required fix:
   - Use React `useId()` or an equivalent React-safe instance prefix.
   - Keep tab/panel ARIA linkage correct:
     - each tab `aria-controls` points to the rendered panel id;
     - panel `aria-labelledby` points to the active tab id.
   - Update `canvas-pane-mode-tabs.test.tsx` so it verifies relationships dynamically instead of expecting fixed literal ids.
   - Preserve current keyboard behavior and labels.

2. `StudioShell.tsx` canvas `ErrorBoundary` currently has `className="h-full"`.
   In the no-ResizeObserver desktop fallback branch, `{canvas}` is a direct flex child. If the canvas crashes there, the fallback may not fill the center pane as intended.
   Required fix:
   - Adjust the canvas ErrorBoundary wrapper class so the fallback remains a valid flex child in all StudioShell layout branches. Prefer the minimal class addition that preserves existing behavior, e.g. include `min-h-0 flex-1` if compatible with current layout.
   - If practical, update `studio-shell-help-busy.test.tsx` or existing responsive/error-boundary test coverage to assert the wrapper/fallback layout contract without making the test brittle.
   - Do not change the AI panel ErrorBoundary unless you find the same flex-child issue applies from source structure.

Self-check required before final summary:
- `git diff --check`
- `npm run test -- src/__tests__/studio/canvas-pane-mode-tabs.test.tsx src/__tests__/studio/studio-shell-help-busy.test.tsx src/__tests__/studio/studio-shell-responsive.test.tsx`
- `npm run typecheck`

Final terminal summary:
- files changed;
- exact fixes made;
- tests run and result;
- any warning / limitation.
