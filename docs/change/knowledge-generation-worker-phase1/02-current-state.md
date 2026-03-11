# Knowledge Generation Worker Phase 1 Current State

## Current execution boundary

### API server

- `cmd/server/main.go`
- `pkg/api/router.go`
- `pkg/generation/processor.go`

The API server starts graph background tasks and the generation processor together. This means generation run execution is API-owned today.

### Worker binary

- `cmd/worker/main.go`
- `pkg/worker/worker.go`

The worker binary is analysis-centric:

- it resolves a language analyzer up front
- it initializes Neo4j and MinIO for analysis execution
- it creates a PostgreSQL analysis queue
- it runs the analysis worker loop

There is no worker mode for generation execution.

## Deployment shape today

- `deployments/docker-compose.yml` has:
  - `server`
  - analysis workers for `go`, `java`, `rust`

There is no `generation-worker` service.

## Key issues

1. API server currently owns a long-running generation execution loop.
2. Worker binary cannot execute generation runs without unnecessary analysis initialization.
3. There is no explicit config switch controlling whether generation execution belongs to API or worker.

## Relevant modules

### Generation runtime

- `pkg/generation/orchestrator.go`
- `pkg/generation/deepseek.go`
- `pkg/generation/prompt.go`
- `pkg/generation/processor.go`

These files are already worker-friendly in logic terms because execution mostly needs:

- PostgreSQL
- generation config

They do not depend on analyzer, Neo4j writes, or S3 uploads for the current phase.

### Config

- `internal/config/config.go`

This already has generation provider config but not execution-boundary config.

## Constraints discovered

- local non-compose flows still benefit from API-owned execution, so the new behavior should be opt-in or environment-controlled
- current worker health endpoints assume DB + Neo4j + S3 for readiness, which is inaccurate for a generation-only worker mode
