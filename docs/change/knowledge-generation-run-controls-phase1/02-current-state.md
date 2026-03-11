# Knowledge Generation Run Controls Phase 1 Current State

## Backend

### Generation API

- `pkg/api/generation/dto.go`
- `pkg/api/generation/service.go`
- `pkg/api/generation/handler.go`

Current capabilities:

- create run
- list runs by project
- get run by id

Missing capabilities:

- cancel run
- retry run
- regenerate from prior artifact/run

### Generation worker/orchestrator

- `pkg/generation/processor.go`
- `pkg/generation/orchestrator.go`

Current behavior:

- worker claims `pending` runs and moves them to `running`
- execution is synchronous per claimed run
- success path persists context items and artifact, then marks the run `success`
- failure path marks the run `failed`

Gap:

- there is no explicit cancellation check once execution starts
- if a run were marked `cancelled` externally today, the success path could still overwrite it back to `success`

### Data model

- `internal/models/generation_run.go`

Available status values already include:

- `pending`
- `running`
- `success`
- `failed`
- `cancelled`

This means phase 1 can reuse the existing status model and does not require schema changes.

## Frontend

### Studio page

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`

Current behavior:

- create generation run
- poll recent runs and artifacts
- show latest run metadata and latest artifact content

Gap:

- no cancel button
- no retry button
- no dedicated rendering of failure detail beyond raw status color

### API client

- `web/app/src/lib/api.ts`

Current generation client only exposes:

- `create`
- `list`
- `get`

## Constraints discovered

- no existing mutation path for run lifecycle control
- cancellation cannot honestly promise immediate abortion of an in-flight DeepSeek request without introducing per-run execution contexts
- retry should be implemented by cloning an old run into a new run because artifacts and context items are already keyed by run id

## Related upstream/downstream modules

- observability already counts `cancelled` runs, so backend control actions can flow into current metrics/UI without extra schema work
- Studio already has periodic polling, so lifecycle control can reuse the same refresh strategy
