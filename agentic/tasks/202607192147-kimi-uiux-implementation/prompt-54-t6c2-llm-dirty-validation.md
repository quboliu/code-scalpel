# Kimi K3 执行任务：T6-C2 `/tack/llm` dirty / grouping / validation 小包

Model/task: resume the same Kimi K3 session for T6-C2 only.

Use documented resume option `-S session_28cbe976-2bd0-4c0c-8c74-d3aa4745a21b`; ignore any `-r` alias printed by Kimi because local `--help` only documents `-S`.

Working directory:

`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`

Required branch:

`feat/202607192147-kimi-uiux-lane-c-t6c-tack-llm-page`

## Current state

T6-C1 is already implemented and independently audited:

- main config query error renders page `ErrorState`;
- tool-routes error renders inline section `ErrorState`;
- `id="flags"` exists;
- `ToggleField` and boolean flags use `role="switch"` + `aria-checked`;
- RouteRow select has accessible name;
- binding/tool-route/flag pending is row-scoped;
- target test currently has 13 tests, Tack suite has 48 tests.

Do not undo T6-C1.

## Read scope

- `src/app/(dashboard)/tack/llm/page.tsx`
- `src/__tests__/tack/llm-page-permissions.test.tsx`
- `messages/en.json`
- `messages/zh.json`
- `messages/zh-TW.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `src/lib/i18n.tsx`
- `src/components/ui/button.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6c-tack-llm-page.md`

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
- Do not implement full inline-English i18n sweep in this prompt unless needed for new labels/errors. Full collection remains T6-C3.

## Implement only these T6-C2 items

### 1. P30 #2 dirty draft protection and reset

For generation and embedding forms:

- server refetch must not overwrite a dirty local draft;
- explicit reset/discard button restores the latest server snapshot and clears `api_key`;
- reset clears dirty state;
- dirty includes secret field edits and every visible generation/embedding field.

Recommended implementation:

- `genDirty` / `embDirty` boolean state;
- `updateGenDraft(patch)` / `updateEmbDraft(patch)` helpers set dirty true;
- `useEffect` only resets draft from server when the corresponding dirty flag is false;
- `resetGenerationDraft()` / `resetEmbeddingDraft()` restores latest `generation`/`embedding` and clears `api_key`.

### 2. P30 #3 submit dirty gating

For generation and embedding `ConfigPanel`:

- submit disabled if locked, pending, not dirty, or numeric validation has errors;
- save remains enabled after a valid edit;
- successful save preserves existing behavior: invalidate config and clear `api_key`.

Do not change T2-F 403 section-lock semantics.

### 3. P30 #4 field grouping

Group fields accessibly without changing the base design language:

- generation connection group: Provider, Model, Base URL, API Key;
- generation runtime group: Max Tokens, Temperature, Timeout, Context Window;
- embedding connection group: Provider, Model, Base URL, API Key;
- embedding dimensions group: Dimensions, Send dimensions.

Use visible group labels and `role="group"` / `aria-label` or semantic `fieldset` / `legend`.

### 4. P30 #6 numeric validation

Add client-side validation:

- `max_tokens` > 0 integer;
- `temperature` between 0 and 2 inclusive;
- `context_window_size` > 0 integer;
- `dimensions` > 0 integer.

Invalid numeric fields must:

- show visible inline error text;
- set `aria-invalid`;
- set `aria-describedby`;
- block submit.

### 5. i18n keys needed for T6-C2 only

Add six-language `tack.llm` keys for new visible strings only:

- `save`
- `saving`
- `reset`
- `groupConnection`
- `groupRuntime`
- `groupDimensions`
- `validationPositiveInteger`
- `validationTemperatureRange`

Use real zh/zh-TW/ja/ko/ru where practical; at minimum all six files must contain identical non-empty key sets.

Do not attempt the full inline-English collection in this prompt.

## Tests to add/update

Extend `src/__tests__/tack/llm-page-permissions.test.tsx`:

1. generation Save is disabled while pristine, enabled after valid edit, disabled again for invalid `max_tokens`, with visible validation text and `aria-invalid`;
2. embedding Save is disabled while pristine, enabled after valid edit, disabled again for invalid `dimensions`, with visible validation text and `aria-invalid`;
3. dirty generation draft is not overwritten by a config refetch, then Reset restores latest server snapshot and disables Save again;
4. API key edit alone makes the form dirty; Reset clears the API key field;
5. grouping labels are present for generation and embedding groups;
6. existing 13 T6-C1/T2-F tests still pass.

Avoid jest-dom matchers; this repo's current test file uses plain `.disabled`, `getAttribute`, and null checks.

## Checks

Run:

```bash
git diff --check
npm run test -- src/__tests__/tack/llm-page-permissions.test.tsx
npm run test -- src/__tests__/tack
npm run typecheck
```

## Report

Update:

`agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6c-tack-llm-page.md`

Keep the T6-C1 history, add a T6-C2 section with:

- changed files;
- P30 #2/#3/#4/#6 mapping;
- exact tests/pass counts;
- six-language key-set confirmation;
- explicit remaining item for T6-C3: full inline-English i18n collection only.

Stop after T6-C2.
