# T6-E `/tack/models` Codex 终审修正：导入 binding 必须校验功能点能力全集

Model/task: continue the same Kimi K3 session for T6-E `/tack/models`.

Read scope:
- `src/app/(dashboard)/tack/models/page.tsx`
- `src/app/(dashboard)/tack/models/lib/registry.ts`
- `src/__tests__/tack/models-page.test.tsx`
- `messages/*.json` only if absolutely necessary
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6e-tack-models-page.md`

Write scope:
- Prefer editing only:
  - `src/app/(dashboard)/tack/models/lib/registry.ts`
  - `src/__tests__/tack/models-page.test.tsx`
  - `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6e-tack-models-page.md`
- Do not edit unrelated pages, generated API files, lockfiles, backend, deployment files, or `commands.md`.

Forbidden:
- No commit, no push, no deploy.
- Do not start/stop services, do not touch port `:3000`.
- Do not touch `main`.
- No subagents.
- Do not broaden T6-E beyond this correction.

Codex audit defect:

`parseImport` currently validates that a binding's `functionKey` is known, `params` keys are valid, and `modelId` exists in either the imported local pool or backend reserved ids. However it does not validate that the chosen `modelId` covers the function point's required capability set.

Concrete invalid import that currently appears accepted:

```json
{
  "schema": "cs-models-blueprint",
  "version": 1,
  "exportedAt": "2026-07-21T00:00:00.000Z",
  "localPool": [],
  "capDefaults": {},
  "bindings": {
    "cody.chat": {
      "modelId": "backend:embedding",
      "params": {}
    }
  }
}
```

`cody.chat` requires `["chat"]`; `backend:embedding` only has `["embedding"]`. This must be rejected by `parseImport` with `{ ok:false, reason:"values" }`, and the page-level import path must leave all three localStorage keys untouched.

Required changes:

1. Update `parseImport` in `registry.ts` so every imported binding with a `modelId` verifies that the referenced model's caps include every required cap in the matching `FUNCTION_POINTS` item.
2. Add at least one pure registry/page test proving a wrong-capability binding import is rejected.
   - Include the backend-reserved-id case above (`cody.chat` → `backend:embedding`).
   - Also cover local-pool wrong capability if it is cheap and clear.
3. If page-level import tests already cover invalid values, extend them so localStorage remains unchanged for this new wrong-capability case.
4. Update the T6-E report so its import validation section truthfully states binding capability-set validation is implemented.
5. Re-run:
   - `git diff --check`
   - `npm run test -- src/__tests__/tack/models-page.test.tsx`
   - `npm run test -- src/__tests__/tack`
   - `npm run typecheck`
   - targeted lint for the changed source/test files

Stop boundary:
- Stop after this correction and print a concise summary with files changed and command results.
- Do not commit/push/deploy.
