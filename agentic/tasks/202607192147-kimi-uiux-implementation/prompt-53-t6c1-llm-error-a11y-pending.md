# Kimi K3 执行任务：T6-C1 `/tack/llm` error/a11y/pending 小包

You are Kimi Code K3. Do not spend a long time restating a plan. Implement the concrete changes below, then run the required checks.

Working directory:

`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`

Required branch:

`feat/202607192147-kimi-uiux-lane-c-t6c-tack-llm-page`

## Read scope

- `src/app/(dashboard)/tack/llm/page.tsx`
- `src/__tests__/tack/llm-page-permissions.test.tsx`
- `messages/en.json`
- `messages/zh.json`
- `messages/zh-TW.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `src/components/hf/ErrorState.tsx`
- `src/components/hf/EmptyState.tsx`
- `src/components/hf/Tag.tsx`
- `src/lib/i18n.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` only lines for T6-C/P30 if needed.

## Write scope

Edit only:

- `src/app/(dashboard)/tack/llm/page.tsx`
- `src/__tests__/tack/llm-page-permissions.test.tsx`
- `messages/en.json`
- `messages/zh.json`
- `messages/zh-TW.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6c-tack-llm-page.md`

Do not edit `commands.md`, prompt files, package/lockfile, generated API files, OpenAPI, other Tack pages, backend, Docker, deployment files, or `e2e/`.

## Hard boundaries

- No main.
- No deployment.
- No services/ports; do not touch `:3000`.
- No dependencies.
- No subagents.
- No Vision UI and no `/agent/config/vision`.
- No T6-D/E/F/G/H.
- This is T6-C1 only. Do not implement dirty draft protection or numeric validation in this prompt; those are T6-C2.

## Implement only these T6-C1 items

1. **P30 #1 main config query error**
   - If `getConfig` fails, render page-level `ErrorState`.
   - Do not render forms/status/default stale values in this branch.
   - Retry calls the config query `refetch`.
   - Add minimal six-language `tack.llm` keys for title/description/retry.

2. **P30 #9 tool-routes partition error**
   - If `getToolRoutes` fails while `getConfig` succeeds, keep the rest of the page visible.
   - Render the Tool Routing section with inline `ErrorState` and retry calls tool-routes `refetch`.
   - Do not treat tool-routes failure as empty state.
   - Add minimal six-language keys for this error.

3. **P30 #5 flags anchor and route naming**
   - Add stable `id="flags"` to the feature flags section.
   - Disambiguate Agent Routing vs Tool Routing with visible descriptions or helper text.
   - Keep heading accessible names `Agent Routing` and `Tool Routing` so existing tests can locate them.

4. **P30 #7 switch/select accessibility**
   - `ToggleField` button must use `role="switch"` and `aria-checked`.
   - Boolean feature flag buttons must use `role="switch"`, `aria-checked`, and an accessible name including the flag key.
   - `RouteRow` select must have an accessible name including the route/component label.

5. **P30 #10 row-level pending**
   - Binding mutation pending disables only the binding row whose component key is in `bindingMutation.variables`.
   - Tool-route mutation pending disables only the tool row whose key is in `toolRouteMutation.variables`.
   - Feature-flag mutation pending disables only the flag whose key equals `flagMutation.variables?.key`.
   - A 403 lock still disables the whole affected section, preserving existing T2-F behavior.
   - Add a short effective-scope hint near binding/tool-route/flags write areas. Minimal six-language key is enough.

## Tests to add/update

Extend `src/__tests__/tack/llm-page-permissions.test.tsx`:

- main config query error renders page ErrorState and not forms/status;
- tool-routes query error renders inline section error while generation/embedding/bindings/execution/flags remain visible;
- `ToggleField` and feature flags expose `role=switch` + `aria-checked`;
- binding/tool-route/flag pending is row-scoped;
- existing 403 section-lock tests still pass. If Save is still always enabled in T6-C1, do not change those helpers unnecessarily.

## Checks

Run:

```bash
git diff --check
npm run test -- src/__tests__/tack/llm-page-permissions.test.tsx
npm run test -- src/__tests__/tack
npm run typecheck
```

## Report

Create/update:

`agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6c-tack-llm-page.md`

Report must explicitly state this is T6-C1 partial completion and list what remains for T6-C2:

- dirty draft protection/reset;
- submit dirty gating;
- field grouping;
- numeric validation;
- full inline-English i18n collection.

Stop after T6-C1.
