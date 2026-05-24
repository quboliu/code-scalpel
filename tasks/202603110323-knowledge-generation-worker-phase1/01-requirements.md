# Knowledge Generation Worker Phase 1 Requirements

## Background

Generation execution now supports real DeepSeek-backed artifacts, but the execution loop still runs inside the API server process. That was acceptable for proving provider integration, but it is the wrong long-term execution boundary:

- provider latency now occupies API-side background capacity
- API replicas would own execution concerns
- execution scaling cannot be reasoned about independently from request serving

The next mainline step is to move generation execution into a dedicated worker process while keeping the current run/artifact contracts intact.

## Goals

- move generation run execution out of the API server process
- reuse the existing worker image/binary where practical
- prevent duplicate execution between API server and worker
- preserve current DeepSeek-first behavior and deterministic fallback
- keep existing run/artifact/Studio APIs unchanged

## Non-Goals

- redesigning the analysis job queue
- creating a generic distributed task framework
- adding retries/regenerate/cancel
- changing artifact schemas or Studio interaction patterns

## Inputs

- pending `generation_runs`
- current generation configuration including provider defaults and DeepSeek credentials
- existing worker deployment model in `docker-compose.yml`

## Outputs

- generation worker mode in the existing worker binary
- server-side config gate that disables API-owned generation execution when worker mode is selected
- compose service for generation worker
- verified end-to-end run processed by the generation worker rather than the API process

## Constraints

- must coexist with current analysis workers
- should minimize churn in the current worker binary and deployment model
- should not require schema migration
- should not break local `go run cmd/server` use cases by default

## Risks

- duplicate execution if API and worker both process pending runs
- worker startup could pull in dependencies not needed for generation mode
- health/readiness behavior may become inaccurate if worker mode is not reflected

## Risk Controls

- add an explicit generation executor mode config gate
- default to API execution for backward compatibility outside compose
- set compose deployment to `worker` mode for generation execution
- make worker mode branch early before analysis-only initialization

## Acceptance Criteria

1. Generation execution can be disabled in the API server through configuration.
2. A worker process can run generation execution without requiring analyzer initialization.
3. Local docker deployment runs generation execution through a dedicated generation worker service.
4. A fresh run still reaches `success` and persists a DeepSeek-backed artifact after the move.
5. No duplicate artifacts are created for the same run during validation.
