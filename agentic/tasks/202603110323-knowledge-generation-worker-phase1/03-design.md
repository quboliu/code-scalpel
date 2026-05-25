# Knowledge Generation Worker Phase 1 Design

## Candidate options

### Option A - Build a brand-new generation worker binary

Pros:

- clean separation

Cons:

- duplicates worker bootstrapping
- adds another binary to maintain immediately

### Option B - Add a worker mode to the existing worker binary

Pros:

- reuses current image, logging, metrics, and compose patterns
- smallest incremental architecture improvement
- keeps future generic execution-plane work possible

Cons:

- requires mode-aware branching in `cmd/worker/main.go`

## Chosen approach

Choose Option B.

## Execution-boundary design

### New config

Add:

- `GenerationConfig.ExecutorMode`
  - values: `api`, `worker`
  - default: `api`
- `WorkerConfig.Mode`
  - values: `analysis`, `generation`
  - default: `analysis`

Behavior:

- API server starts generation processor only when `Generation.ExecutorMode == "api"`
- generation worker service starts the same processor when `Worker.Mode == "generation"`

### Worker branching

`cmd/worker/main.go` will branch early:

- `analysis` mode:
  - existing behavior
- `generation` mode:
  - connect only to PostgreSQL
  - start a lightweight metrics/health server
  - construct `pkg/generation.Processor`
  - run until context cancellation

### Readiness model

- analysis worker readiness remains DB + Neo4j + S3
- generation worker readiness checks DB only

### Compose changes

Add a dedicated service:

- `generation-worker`

Environment:

- `WORKER_MODE=generation`
- `WORKER_METRICS_PORT=9094`
- generation provider env vars including `DEEPSEEK_API_KEY`

Update `server` environment:

- `GENERATION_EXECUTOR_MODE=worker`

## Compatibility impact

- no API surface changes
- no schema changes
- compose deployment topology gains one service

## Rollback plan

1. remove `generation-worker` service from compose
2. set `GENERATION_EXECUTOR_MODE=api`
3. keep worker mode additions dormant
4. redeploy server

## Validation plan

- `go test -buildvcs=false ./...`
- rebuild server/worker images
- redeploy server + generation worker
- create a fresh generation run
- confirm run succeeds and artifact is created once
- confirm API server no longer owns generation execution in the configured deployment mode
