# Knowledge Generation Run Controls Phase 1 Verification

## Build and test

### Backend

Command:

```bash
PATH=/usr/local/go/bin:$PATH /usr/local/go/bin/go test -buildvcs=false ./...
```

Result:

- passed

### Frontend

Command:

```bash
npm run build
```

Result:

- passed
- `/projects/[id]/studio` built successfully with the new control actions

## Deployment

Commands:

```bash
docker compose -f deployments/docker-compose.yml build server worker frontend
docker compose -f deployments/docker-compose.yml up -d server generation-worker frontend
```

Verified endpoints:

- `http://localhost:8080/health` -> healthy
- `http://localhost:9094/ready` -> ready
- `http://localhost:3000/projects/38bbdaeb-491f-4292-9933-813566959cf0/studio` -> `200`

## Core lifecycle validation

Authenticated with the bootstrap admin account and used project:

- project id: `38bbdaeb-491f-4292-9933-813566959cf0`
- template id: `1c5f6d6e-92f0-4331-87e0-a2d476eac0f8`
- template version id: `34502d1a-b6b9-4f27-9443-282339740368`

### 1. Pending cancel

Validation method:

- stopped `generation-worker`
- created a fresh run
- cancelled it while still pending
- restarted `generation-worker`
- confirmed the run stayed cancelled

Observed values:

- run id: `91f3c16c-1ea9-429c-a731-970828436e66`
- create provider: `deepseek`
- cancel response status: `cancelled`
- final status after worker restart: `cancelled`
- `completed_at`: `2026-03-11T06:34:28Z`

Conclusion:

- pending cancel works
- cancelled run is not later reclaimed and executed by the worker

### 2. Running cancel

Validation method:

- created a fresh run with worker enabled
- polled until the run reached `running`
- called cancel
- waited for final status
- confirmed no artifact was created for the cancelled run

Observed values:

- run id: `9555972b-0146-47d6-8a3a-5eca5bf4836c`
- create provider: `deepseek`
- status before cancel: `running`
- cancel response status: `cancelled`
- final status: `cancelled`
- artifact count for this run: `0`

Conclusion:

- running cancel works in the validated path
- the worker/orchestrator no longer overwrites a cancelled run back to `success`

### 3. Retry cancelled run

Validation method:

- retried the cancelled run above
- confirmed a new run id was created
- waited for the new run to complete
- verified the new artifact persisted

Observed values:

- retried from run: `9555972b-0146-47d6-8a3a-5eca5bf4836c`
- new run id: `0c4b3311-bb39-4378-986a-d3c04872cd8b`
- retry provider: `deepseek`
- retry initial status: `pending`
- retry final status: `success`
- artifact id: `f191e033-ef7e-4b12-ba34-e87129e508b5`
- artifact engine: `deepseek`

Conclusion:

- retry creates a fresh run rather than mutating the old one
- the retried run can execute normally and persist a fresh artifact

## Observability follow-through

Checked `GET /api/v1/observability/overview` after the validation run set.

Observed generation summary:

- `runs_total = 10`
- `success_runs = 8`
- `cancelled_runs = 2`
- `artifacts_total = 8`

Recent generation statuses included:

- `0c4b3311-bb39-4378-986a-d3c04872cd8b` -> `success`
- `9555972b-0146-47d6-8a3a-5eca5bf4836c` -> `cancelled`
- `91f3c16c-1ea9-429c-a731-970828436e66` -> `cancelled`

This confirms the new control actions flow into existing generation observability.

## Verification limits

- no browser automation was run
- running cancel remains best-effort and cannot forcibly terminate an already in-flight provider HTTP request; the validated guarantee is that a cancelled run does not persist as `success` in the exercised path
