# Knowledge Generation Observability Phase 1 Current State

## Current observability implementation

### Metrics

- `pkg/metrics/metrics.go`

Current metrics cover:

- HTTP
- analysis worker jobs
- graph
- storage

There are no generation-specific counters, gauges, or histograms.

### Observability API

- `pkg/api/observability/dto.go`
- `pkg/api/observability/service.go`

The API currently returns:

- generic service health
- analysis-oriented summary fields
- analysis job distributions and recent/stalled jobs
- worker pools for `go`, `java`, `rust`

There is no generation-specific response section.

### Observability UI

- `web/app/src/app/(dashboard)/observability/page.tsx`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`

The page renders:

- summary cards from analysis counts
- service health
- quick links
- generic metric cards
- analysis job distributions
- analysis worker pools

## Gaps

- no generation run queue depth metric
- no generation runs in progress metric
- no generation success/failure rate metric
- no recent generation run list in observability
- no generation worker service status card

## Relevant runtime modules

### Generation runtime

- `pkg/generation/processor.go`
- `pkg/generation/orchestrator.go`

These are the right insertion points for:

- in-progress gauges
- duration histograms
- processed/failure counters

### Deployment

- `deployments/prometheus/prometheus.yml`
- `deployments/docker-compose.yml`

Prometheus already scrapes `generation-worker:9094`, so the data path exists; only the metric names and dashboard queries are missing.

### Configuration

- `internal/config/config.go`

The current observability config only knows about:

- Prometheus
- Grafana
- Neo4j browser
- MinIO console

There is no dedicated generation worker health URL/public URL, so the dashboard cannot probe or deep-link the generation worker explicitly without adding configuration.

### Runtime secret wiring

- `deployments/docker-compose.yml`
- `internal/config/config.go`

Generation execution can read `.api_key` when running directly from the repository root, but the compose deployment did not mount `.api_key` into the `server` or `generation-worker` containers. That means a container recreate without exporting `DEEPSEEK_API_KEY` can silently fall back to `rule-based`, which is a mainline reliability gap discovered during validation.

## Constraints discovered

- current observability DTO naming is analysis-specific in places (`Jobs`, `worker_pools`)
- additive response extensions are safer than renaming the existing sections
