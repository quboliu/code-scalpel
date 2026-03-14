# Knowledge Generation Observability Phase 1 Change Summary

## What changed

### Backend metrics

- added `codescalpel_generation_*` Prometheus metrics in `pkg/metrics/metrics.go`
- instrumented `pkg/generation/processor.go` for:
  - queue depth
  - in-progress gauge
  - processed success/failure counters
  - run duration histogram

### Observability API

- extended `pkg/api/observability/dto.go` with:
  - `GenerationSection`
  - `GenerationSummary`
  - `ObservedGenerationRun`
- extended `pkg/api/observability/service.go` to:
  - aggregate generation run/artifact counts from PostgreSQL
  - list recent generation runs
  - query generation metrics from Prometheus
  - expose generation worker service health
  - guard against `NaN`/`Inf` metric values before JSON serialization

### Frontend

- extended `web/app/src/lib/api.ts` observability types with the additive `generation` section
- updated `web/app/src/lib/i18n.tsx` with generation observability copy
- updated `web/app/src/app/(dashboard)/observability/page.tsx` to render:
  - generation summary cards
  - generation metric cards
  - recent generation run list

### Deployment/configuration

- extended `internal/config/config.go` with:
  - `GENERATION_WORKER_URL`
  - `GENERATION_WORKER_PUBLIC_URL`
- updated `deployments/docker-compose.yml` to:
  - pass generation worker observability URLs to `server`
  - mount `.api_key` read-only into `server`
  - mount `.api_key` read-only into `generation-worker`

## Why it changed

- the dashboard previously had no visibility into the mainline generation path
- generation worker health and backlog were operational blind spots
- compose redeploys could silently drop DeepSeek execution if `DEEPSEEK_API_KEY` was not re-exported
- Prometheus quantile queries needed defensive handling so empty windows would not produce JSON serialization errors

## Files changed

- `internal/config/config.go`
- `deployments/docker-compose.yml`
- `pkg/metrics/metrics.go`
- `pkg/generation/processor.go`
- `pkg/api/observability/dto.go`
- `pkg/api/observability/service.go`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/observability/page.tsx`
- `docs/change/202603110323-knowledge-generation-observability-phase1/02-current-state.md`
- `docs/change/202603110323-knowledge-generation-observability-phase1/03-design.md`
- `docs/change/202603110323-knowledge-generation-observability-phase1/04-verification.md`

## Interface/config/data impact

### API impact

- additive response change only
- `GET /api/v1/observability/overview` now returns a new top-level `generation` section

### Config impact

- new observability config keys:
  - `GENERATION_WORKER_URL`
  - `GENERATION_WORKER_PUBLIC_URL`

### Deployment impact

- compose now mounts `.api_key` into `server` and `generation-worker`

### Data/schema impact

- no schema migration
- no table changes

## Risk assessment

This is a medium-to-high risk change because it includes:

- public API response expansion
- Prometheus query additions
- production/deployment configuration changes
- runtime secret wiring changes

Primary risks:

- frontend/backend contract drift on the new `generation` section
- observability endpoint instability if Prometheus returns empty/NaN values
- incorrect container secret wiring causing DeepSeek fallback or startup issues

## Rollback plan

1. remove the `generation` section from observability DTO/service/UI
2. remove generation metric instrumentation and Prometheus queries
3. remove `GENERATION_WORKER_URL` / `GENERATION_WORKER_PUBLIC_URL`
4. remove `.api_key` bind mounts from compose
5. rebuild and redeploy `server`, `generation-worker`, and `frontend`

## Monitoring points

- `GET /api/v1/observability/overview` latency and status code
- `codescalpel_generation_runs_processed_total`
- `codescalpel_generation_run_queue_depth`
- generation worker `/ready`
- latest run provider/model in `generation.recent`

## Known limits

- rate-window generation metrics can remain unavailable until Prometheus has enough samples
- no browser automation coverage was added
