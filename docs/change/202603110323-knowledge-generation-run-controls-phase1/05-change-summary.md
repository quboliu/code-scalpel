# Knowledge Generation Run Controls Phase 1 Change Summary

## What changed

### Generation API

Added owner-only lifecycle control endpoints:

- `POST /api/v1/generation/runs/:id/cancel`
- `POST /api/v1/generation/runs/:id/retry`

Backend logic added in:

- `pkg/api/generation/service.go`
- `pkg/api/generation/handler.go`

### Worker/orchestrator execution guards

Added cancellation-aware execution behavior in:

- `pkg/generation/orchestrator.go`
- `pkg/generation/processor.go`

Key behavior changes:

- cancelled runs are detected before execution starts
- cancelled runs are checked again before success/artifact persistence
- processor records cancelled outcomes without marking the run failed

### Studio UI

Updated:

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/lib/utils.ts`

UI additions:

- cancel button for `pending` / `running`
- retry button for terminal runs
- failure detail display using `error_message`
- query invalidation after control actions

## Why it changed

- users could see failed or stuck generation runs but could not recover or stop them
- retrying required manual re-entry through the form
- cancelling a running run previously had no safe execution-path support

## Files changed

- `pkg/api/generation/service.go`
- `pkg/api/generation/handler.go`
- `pkg/generation/orchestrator.go`
- `pkg/generation/processor.go`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/lib/utils.ts`
- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `docs/change/202603110323-knowledge-generation-run-controls-phase1/01-requirements.md`
- `docs/change/202603110323-knowledge-generation-run-controls-phase1/02-current-state.md`
- `docs/change/202603110323-knowledge-generation-run-controls-phase1/03-design.md`
- `docs/change/202603110323-knowledge-generation-run-controls-phase1/04-verification.md`

## Interface/config/data impact

### API impact

Additive only:

- `POST /api/v1/generation/runs/:id/cancel`
- `POST /api/v1/generation/runs/:id/retry`

### Config impact

- none

### Schema/data impact

- no schema migration
- retry creates a new `generation_runs` row
- old run history remains intact

## Risk assessment

This is a medium-risk change because it affects public generation lifecycle APIs and worker execution behavior.

Main risks:

- cancellation race with the final persistence step
- retry recreating invalid historical inputs
- UI exposing actions in states the backend rejects

Mitigations applied:

- backend state checks and ownership checks
- success path now checks for cancellation under transaction lock
- retry only allowed from terminal states

## Rollback plan

1. remove cancel/retry routes from generation handler
2. remove cancel/retry service methods
3. remove cancellation guards from orchestrator/processor
4. remove Studio action buttons
5. rebuild and redeploy `server`, `generation-worker`, and `frontend`

## Known limits

- running cancel is best-effort rather than hard kill
- no separate regenerate/revision lineage UI yet
- no feedback/rating loop yet
