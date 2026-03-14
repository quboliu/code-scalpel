# Knowledge Generation Mainline Compass

## Current Status

The knowledge-generation mainline is already operational end-to-end.

Current validated flow:

- Studio creates generation runs
- `generation-worker` owns execution
- DeepSeek is the preferred provider
- artifacts are persisted and shown in Studio
- observability includes generation metrics and generation worker health
- users can cancel and retry runs

In practical terms, the mainline today is:

`Studio -> generation run -> generation-worker -> DeepSeek -> artifact -> observability -> cancel/retry`

## What Is Already Done

Completed phases:

- schema phase1
- template API phase1
- template UI phase1
- generation run API phase1
- Studio run UI phase1
- execution + artifact phase1
- DeepSeek phase1
- generation worker phase1
- generation observability phase1
- generation run controls phase1

Most relevant closure docs:

- `docs/change/202603110323-knowledge-generation-worker-phase1/06-closure.md`
- `docs/change/202603110323-knowledge-generation-observability-phase1/06-closure.md`
- `docs/change/202603110323-knowledge-generation-run-controls-phase1/06-closure.md`

## Key Modules

Backend:

- `pkg/api/generation/`
- `pkg/generation/`
- `pkg/api/artifact/`
- `pkg/api/observability/`
- `cmd/worker/main.go`
- `internal/config/config.go`
- `deployments/docker-compose.yml`

Frontend:

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `web/app/src/app/(dashboard)/observability/page.tsx`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`

## Operational Caveats

- generation execution is worker-owned and still polling-based, not queue-notification-based
- running cancel is cooperative / best-effort, not a hard process kill
- DeepSeek runtime access depends on `.api_key` being mounted into `server` and `generation-worker`
- some Prometheus rate-window generation metrics can remain temporarily unavailable right after restart

## Immediate Next Step

The next recommended mainline step is:

**artifact feedback / revision workflow**

Why this is next:

- execution is already usable
- observability is already present
- cancel/retry is already present
- the biggest remaining product gap is what happens *after* a generated artifact is produced

The successor should focus on:

1. feedback capture on artifacts
2. revision / regenerate workflow
3. clearer artifact iteration history

## Suggested Execution Order

1. Read the three latest closure docs listed above.
2. Inspect the current Studio page and generation API surface.
3. Design artifact feedback / revision as a separate phase.
4. Only after that, consider deeper queue/cancellation semantics if still needed.
