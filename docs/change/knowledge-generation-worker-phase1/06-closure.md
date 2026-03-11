# Knowledge Generation Worker Phase 1 Closure

## Completion status

This phase is complete for the scoped execution-boundary move.

## Acceptance criteria review

| Acceptance Criteria | Status | Evidence |
| --- | --- | --- |
| AC-1: generation execution can be disabled in API server by config | Done | `pkg/api/router.go` now gates processor startup on `Generation.RunsInAPI()` |
| AC-2: worker can run generation execution without analyzer initialization | Done | `cmd/worker/main.go` now branches into `generation` mode before analyzer/Neo4j/MinIO setup |
| AC-3: local docker deployment runs generation through dedicated generation worker | Done | compose now includes `generation-worker`; validated service health on `:9094` |
| AC-4: fresh run still succeeds and persists DeepSeek-backed artifact | Done | run `cff80a2f-7716-4304-a458-69fa4b4ed949` reached `success`; artifact `dd058cf3-2998-47e0-8458-37243b401886` persisted with `engine = deepseek` |
| AC-5: no duplicate artifacts are created for the same run | Done | artifact query for the validated run returned exactly one artifact |

## Evidence summary

- `go test -buildvcs=false ./...` passed
- server and worker images rebuilt successfully
- generation worker health and readiness returned healthy/ready
- generation worker logs show the validated run being claimed and completed
- API server logs only show request/query access for that run

## Remaining issues

- generation still uses polling rather than a proper queued execution plane
- there are no dedicated generation Prometheus metrics yet
- failure-path behavior with worker outage was not forced live

## Release recommendation

This phase is releasable for the current local/mainline deployment. It corrects the execution boundary without changing user-facing APIs.

Operational recommendation:

- keep `GENERATION_EXECUTOR_MODE` explicit in deployment
- monitor `pending` run buildup after rollout

## Follow-up work

1. add dedicated generation metrics and backlog visibility
2. move from polling to an explicit queue or notification mechanism
3. add retry/regenerate/cancel around worker-owned execution
4. consider splitting analysis and generation worker images if their runtime footprints continue to diverge
