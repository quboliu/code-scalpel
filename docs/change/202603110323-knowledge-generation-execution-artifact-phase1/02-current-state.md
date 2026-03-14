# Knowledge Generation Execution + Artifact Phase 1 Current State

## Current implementation location

### Generation run API

- `pkg/api/generation/service.go`
- `pkg/api/generation/handler.go`
- `pkg/api/generation/dto.go`

These files support run creation, list, and detail, but not execution.

### Studio UI

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`

Studio already submits runs and polls recent run status.

### Persistence models already present

- `internal/models/generation_run.go`
- `internal/models/generation_context_item.go`
- `internal/models/generation_artifact.go`
- `internal/models/generation_feedback.go`
- `internal/models/template.go`
- `internal/models/template_version.go`

### Existing insight snapshot source

- `internal/models/graph_insight_snapshot.go`
- `pkg/api/graph/service.go`

Insight snapshots are already persisted and keyed by project plus a version string derived from the latest successful analysis job completion timestamp.

## Key code paths

### Run creation path

1. Studio calls `api.generation.create(...)`
2. `pkg/api/generation/handler.go` validates request and delegates to service
3. `pkg/api/generation/service.go` validates project/template/source job and inserts a `generation_runs` row
4. run status remains `pending`

### Background task path today

- `cmd/server/main.go` creates router and calls `router.StartBackgroundTasks(appCtx)`
- `pkg/api/router.go` currently only starts graph-related background tasks

There is no generation runtime hooked into this lifecycle.

### Worker path today

- `cmd/worker/main.go`
- `pkg/worker/worker.go`
- `pkg/queue/postgres_queue.go`

This stack only processes analysis `jobs`. It does not know about `generation_runs`.

## Data flow and related tables

### `generation_runs`

Stores request metadata, source provenance, lifecycle timestamps, and error state.

### `generation_context_items`

Designed to store evidence selected for a run, but currently unused.

### `generation_artifacts`

Designed to store output revisions, but currently unused.

### `graph_insight_snapshots`

Already stores structured project insight payloads that can seed a deterministic first artifact.

## Known gaps

- no orchestrator package
- no execution claim/transition logic
- no context snapshot persistence
- no artifact persistence
- no artifact HTTP API
- no Studio artifact preview
- no LLM/provider integration anywhere in the repository

## Upstream and downstream impact

### Upstream dependencies

- successful analysis job must exist
- template version must exist
- optional graph insight snapshot may exist

### Downstream consumers affected

- Studio can finally show real output
- future artifact pages can reuse the same artifact API
- future retry/regenerate/export/feedback work will depend on run/artifact lifecycle established here

## Constraints discovered from current code

- there is no separate generation worker queue yet, so the first implementation should reuse API-side background processing
- graph insight snapshots are keyed by analysis completion timestamp rather than commit hash
- current frontend already treats statuses like `running`, `planning`, `validating`, `success`, and `failed` as valid display states
