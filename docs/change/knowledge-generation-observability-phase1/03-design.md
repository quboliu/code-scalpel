# Knowledge Generation Observability Phase 1 Design

## Candidate options

### Option A - Reuse analysis job metrics and overload labels

Pros:

- fewer new metrics

Cons:

- semantically wrong because generation runs are not analysis jobs
- makes dashboards ambiguous

### Option B - Add dedicated generation metrics and dedicated dashboard sections

Pros:

- clear separation between analysis and generation
- aligns with the domain separation already introduced in schema/API
- easier to evolve later

Cons:

- larger additive DTO/UI change

## Chosen approach

Choose Option B.

## Metrics design

Add generation metrics in `pkg/metrics/metrics.go`:

- `codescalpel_generation_runs_processed_total{status,provider}`
- `codescalpel_generation_run_duration_seconds{provider}`
- `codescalpel_generation_runs_in_progress`
- `codescalpel_generation_run_queue_depth`

Update `pkg/generation/processor.go` to:

- set queue depth periodically
- increment/decrement in-progress gauge
- record duration
- count success/failure outcomes with provider label

## Observability API design

Extend DTOs with:

- `GenerationSummary`
- `GenerationSection`
- `ObservedGenerationRun`

Extend overview response with:

- top-level `generation` section

Service changes:

- count generation runs by status from PostgreSQL
- list recent generation runs visible to the current user
- collect generation metric snapshots from Prometheus
- add generation worker service health via configurable internal/public URLs

## Configuration design

Extend `ObservabilityConfig` with:

- `GENERATION_WORKER_URL`
- `GENERATION_WORKER_PUBLIC_URL`

Use the internal URL for API-side health probing and the public URL for dashboard deep links.

## Runtime deployment hardening

Update compose so both `server` and `generation-worker` mount the repository `.api_key` file read-only at `/app/.api_key`.

Reason:

- keep the key out of the image layer
- keep the existing config loader behavior unchanged
- avoid losing DeepSeek execution after a plain `docker compose up -d` that does not export `DEEPSEEK_API_KEY`

## Frontend design

Update observability page to add:

- generation summary cards
- generation metrics cards or grouped section
- recent generation run list
- service card for generation worker

Preserve existing analysis sections rather than replacing them.

## Compatibility impact

- additive API response changes only
- additive config changes only
- existing observability consumers remain compatible if they ignore unknown fields

## Rollback plan

1. stop emitting generation metrics
2. remove generation sections from observability DTO/service/UI
3. redeploy server/frontend/generation-worker

## Validation plan

- `go test -buildvcs=false ./...`
- `npm run build`
- redeploy server/frontend/generation-worker
- create a fresh generation run
- confirm Prometheus exposes `codescalpel_generation_*` metrics
- confirm observability API contains generation summary data
- confirm compose-mounted `.api_key` keeps new runs on `deepseek`
- confirm observability page builds and route returns `200`
