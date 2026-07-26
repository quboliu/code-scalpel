# Kimi K3 执行任务：T6-C Tack LLM 页精修

Model/task: Kimi Code K3 implementation batch T6-C.

You are working inside:

`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`

Current branch must be:

`feat/202607192147-kimi-uiux-lane-c-t6c-tack-llm-page`

## Read scope

Read only these files/directories as needed:

- `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md`
- `src/app/(dashboard)/tack/llm/page.tsx`
- `src/__tests__/tack/llm-page-permissions.test.tsx`
- `messages/en.json`
- `messages/zh.json`
- `messages/zh-TW.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `src/lib/api/domains/agent.ts`
- `src/lib/api/types/agent.ts`
- `src/lib/api-types.gen.ts`
- `openapi/openapi.yaml`
- `src/lib/i18n.tsx`
- `src/components/hf/ErrorState.tsx`
- `src/components/hf/EmptyState.tsx`
- `src/components/hf/CardSkeleton.tsx`
- `src/components/hf/Tag.tsx`
- `src/components/ui/button.tsx`
- Nearby Tack tests only for style, if needed: `src/__tests__/tack/*.test.tsx`

## Write scope

Edit only these files:

- `src/app/(dashboard)/tack/llm/page.tsx`
- `src/__tests__/tack/llm-page-permissions.test.tsx`
- `messages/en.json`
- `messages/zh.json`
- `messages/zh-TW.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6c-tack-llm-page.md`

Do not edit `commands.md`, this prompt file, package/lockfile, generated API files, OpenAPI, other Tack pages, backend, Docker, deployment files, or any file under `e2e/`.

## Hard forbidden items

- Do not touch `main`.
- Do not deploy.
- Do not start/stop services.
- Do not touch port `:3000`.
- Do not add/remove dependencies.
- Do not use subagents.
- Do not implement T6-D/E/F/G/H.
- Do not add a Vision UI or call `/agent/config/vision`; B1 phase 3 remains blocked.
- Do not infer user role/capability from frontend user data.
- Do not invent fixed feature-flag schemas. OpenAPI says `feature_flags` is an arbitrary JSON map.

## Source facts already established by Codex

- `src/app/(dashboard)/tack/llm/page.tsx` already contains T2-F 403 handling for five visible write sections:
  - `generation`
  - `embedding`
  - `bindings`
  - `toolRoutes`
  - `flags`
- Backend/OpenAPI has `/agent/config/vision`, but the page does not expose a vision write surface. Do not add one.
- `getConfig` (`queryKey: ['tack-config']`) and `getToolRoutes` (`queryKey: ['tool-routes']`) are independent queries. T6-C must distinguish their errors.
- `messages.*.tack.llm` currently has only: `adminOnlyRuntimeConfig`, `agentConfig`, `envNote`, `flags`, `provider`, `title`.
- Existing test file is `src/__tests__/tack/llm-page-permissions.test.tsx`; extend it rather than creating an unrelated duplicate.
- `src/lib/i18n.tsx` supports `t(key, vars)` interpolation with `{name}` placeholders.

## Implement T6-C / P30 #1—#7 and #9—#11

### 1. P30 #1: main config query error

If `getConfig` fails:

- render a page-level `ErrorState`;
- do not render forms, status tiles, route rows, flags, or stale default config values;
- include retry that refetches `['tack-config']`;
- use localized title/description/retryLabel from `messages.tack.llm`;
- preserve loading skeleton behavior.

### 2. P30 #9: dual-query partition error

Treat `getToolRoutes` failure as a section-level error only:

- the main LLM config page and generation/embedding/bindings/execution/flags still render if `getConfig` succeeds;
- the Tool Routing section renders inline `ErrorState` with retry for `['tool-routes']`;
- do not hide the entire page for tool-routes failure;
- do not show an empty state for a failed tool-routes query.

### 3. P30 #2 and #3: dirty draft protection and submit gating

For generation and embedding forms:

- server refetch must not overwrite a dirty local draft;
- provide an explicit reset/discard control that restores the current server snapshot and clears the secret field;
- submit buttons are enabled only when:
  - section is not locked;
  - mutation is not pending;
  - local draft is dirty;
  - numeric validation has no error.
- preserve existing behavior that successful save invalidates config and clears `api_key`.

Dirty must include secret field edits and all visible generation/embedding fields.

### 4. P30 #4: field grouping

Make generation and embedding panels easier to scan without changing the base design language:

- group provider/model/base URL/API key as credentials/connection;
- group generation numeric/runtime knobs separately;
- group embedding dimensions/send_dimensions separately;
- use semantic fieldsets/legends or equivalent accessible group labels.

### 5. P30 #5: naming disambiguation and `#flags` anchor

- Disambiguate “Agent Routing” vs “Tool Routing” in labels/descriptions.
- Give the feature flags section a stable `id="flags"` target so `/tack/llm#flags` lands on it.
- Keep the `/tack` overview link contract intact.

### 6. P30 #6: flags current-state clarity and numeric validation

- For feature flags, show current value type clearly:
  - boolean flags remain toggleable;
  - non-boolean flags remain read-only Tags / values unless an existing API contract supports safe editing. Do not invent editors.
- Add visible “effective immediately / global runtime scope” style copy near flags and writes.
- Add client-side numeric validation for generation and embedding numeric fields:
  - `max_tokens` > 0 integer;
  - `temperature` between 0 and 2 inclusive;
  - `context_window_size` > 0 integer;
  - `dimensions` > 0 integer.
- Invalid numeric fields must have `aria-invalid`, `aria-describedby`, visible inline error text, and must block submit.

### 7. P30 #7: accessibility for toggles/selects/flags

- `ToggleField` buttons must expose `role="switch"` and `aria-checked`.
- Boolean flag toggles must expose `role="switch"`, `aria-checked`, and an accessible name including the flag key.
- Selects must have accessible names from their labels.
- Feature flag values must have accessible labels or text that clarify key/value/type.

### 8. P30 #10: row-level pending and effective-scope hint

- Binding and tool-route select changes should only disable the row being changed, not every row in the section.
- Boolean feature-flag toggle pending should only disable the flag being changed, not every flag.
- Add an effective-scope hint to write areas: changes apply globally / immediately to runtime configuration.
- Preserve T2-F behavior: a 403 still locks the relevant whole section, and prior locks stay accumulated.

### 9. P30 #11: inline English i18n collection

Move LLM-page user-facing inline English/Chinese strings into `messages/*.json` under `tack.llm`.

Minimum required keys include:

- page load error title/description/retry
- tool routes load error title/description/retry
- save/saving/reset/apply-scope text
- configured/missing key/enabled/disabled/unbound/provider count
- generation/embedding panel titles, fields, groups, status tiles
- route section titles/descriptions/empty text
- execution labels
- feature flags empty/type/value/toggle labels
- success and error toast text
- API key placeholder
- numeric validation messages

Use real localized Chinese for `zh.json`; for ja/ko/ru/zh-TW, it is acceptable to use consistent English fallback only if the surrounding file already does so for `tack.llm`, but all six files must contain the same key set and non-empty values.

## Tests

Extend `src/__tests__/tack/llm-page-permissions.test.tsx` to cover at least:

1. main config query error renders page ErrorState and not stale forms/status;
2. tool-routes query error renders only section inline ErrorState while other config sections remain visible;
3. dirty draft is not overwritten by config refetch, reset restores server snapshot and clears dirty state;
4. generation submit disabled until dirty, blocked by invalid numeric values, and invalid input exposes `aria-invalid` + visible message;
5. `ToggleField` and boolean feature flags expose `role=switch` + `aria-checked`;
6. binding/tool-route row pending is row-scoped, not section-wide;
7. existing T2-F 403 tests still pass and keep accumulated section-lock behavior.

## Self-check before finishing

Run:

```bash
git diff --check
npm run test -- src/__tests__/tack/llm-page-permissions.test.tsx
npm run test -- src/__tests__/tack
npm run typecheck
```

If the first three pass but typecheck is slow, wait. Do not skip it.

Also run deterministic scans:

```bash
git status --short
rg -n "leave blank to keep|Generation configuration saved|Embedding configuration saved|Save failed|Update failed|Binding update failed|Tool route updated|No feature flags|No routable providers|Agent Routing|Tool Routing|Max Tokens|Context Window|Send dimensions|Default Route|missing key" 'src/app/(dashboard)/tack/llm/page.tsx'
```

The scan should return no user-facing inline strings unless you intentionally justify a non-user-facing constant in the report.

## Report

Create:

`agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6c-tack-llm-page.md`

The report must include:

- exact changed files;
- mapping from P30 #1—#7/#9—#11 to implementation;
- tests run with exact pass counts;
- i18n key-set confirmation for all six message files;
- explicit non-goals: no vision UI, no B1 phase 3, no other Tack pages, no deploy, no main, no `:3000`;
- any residual risk.

Stop after T6-C only. Do not begin T6-D.
