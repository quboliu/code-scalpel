# Knowledge Generation Worker Phase 1 Change Summary

## What changed

- added execution-boundary config for generation:
  - `GENERATION_EXECUTOR_MODE`
- added worker mode config:
  - `WORKER_MODE`
- stopped API-side generation processor startup when executor mode is `worker`
- added a `generation` mode to the existing worker binary
- added a `generation-worker` compose service
- added Prometheus scrape config for the generation worker

## Why this change was made

DeepSeek-backed generation is now real and latency-bearing. Keeping execution inside the API server is the wrong operational boundary. This phase moves generation execution to a dedicated worker process without changing the public run/artifact APIs.

## Files changed

### Documentation

- `docs/change/202603110323-knowledge-generation-worker-phase1/01-requirements.md`
- `docs/change/202603110323-knowledge-generation-worker-phase1/02-current-state.md`
- `docs/change/202603110323-knowledge-generation-worker-phase1/03-design.md`
- `docs/change/202603110323-knowledge-generation-worker-phase1/04-verification.md`
- `docs/change/202603110323-knowledge-generation-worker-phase1/05-change-summary.md`
- `docs/change/202603110323-knowledge-generation-worker-phase1/06-closure.md`

### Backend / runtime

- `internal/config/config.go`
- `pkg/api/router.go`
- `pkg/generation/processor.go`
- `cmd/worker/main.go`

### Deployment / observability

- `deployments/docker-compose.yml`
- `deployments/prometheus/prometheus.yml`

## Config changes

Added:

- `GENERATION_EXECUTOR_MODE=api|worker`
- `WORKER_MODE=analysis|generation`

Current compose defaults this deployment to:

- `GENERATION_EXECUTOR_MODE=worker`
- dedicated `generation-worker` service

## Risk assessment

- deployment topology changed by adding a new long-running service
- wrong env combinations could leave generation idle if neither API nor worker owns execution
- generation worker metrics now require Prometheus scrape awareness

## Rollback plan

1. set `GENERATION_EXECUTOR_MODE=api` on `server`
2. remove or stop `generation-worker`
3. redeploy `server`
4. keep worker mode additions dormant

## Monitoring recommendations

- watch generation worker health and readiness on `:9094`
- watch generation run completion latency after the move
- watch for runs stuck in `pending`, which would indicate ownership misconfiguration

## Known limitations

- generation worker still polls the `generation_runs` table directly
- no queue/backpressure model yet
- analysis workers and generation worker still share one image
- no specialized generation metrics beyond generic logs/health at this stage
