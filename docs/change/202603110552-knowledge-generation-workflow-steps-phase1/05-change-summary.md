# Change Summary: 202603110552-knowledge-generation-workflow-steps-phase1

## What Changed

- Added structured workflow-step recording to generation execution.
- Persisted workflow-step timelines into `generation_runs.context_plan`.
- Exposed workflow steps in artifact report JSON and markdown output.

## Why

The previous generation pipeline only exposed coarse run status and aggregate context metadata. That made it difficult to answer:

- which stage consumed the time
- whether retrieval had executed
- whether persistence had completed
- where a future agent-style workflow should anchor observable step boundaries

This change makes the existing single-pass pipeline step-oriented without introducing a new table or a full workflow engine.

## Files Changed

- `pkg/generation/orchestrator.go`
- `pkg/generation/workflow_steps.go`
- `pkg/api/artifact/dto.go`
- `pkg/api/artifact/service.go`
- `docs/change/202603110552-knowledge-generation-workflow-steps-phase1/04-verification.md`
- `docs/change/202603110552-knowledge-generation-workflow-steps-phase1/05-change-summary.md`
- `docs/change/202603110552-knowledge-generation-workflow-steps-phase1/06-closure.md`

## Interface and Data Impact

- No database schema change.
- No route change.
- Additive API change:
  - artifact report JSON now includes `workflow_steps`.
- Additive run data change:
  - `generation_runs.context_plan` now includes:
    - `workflow_steps`
    - `workflow_step_count`
    - `workflow_last_status`

## Rollback

If rollback is needed:

1. Revert `pkg/generation/orchestrator.go`
2. Revert `pkg/generation/workflow_steps.go`
3. Revert artifact report DTO/service changes
4. Rebuild and redeploy `server` and `generation-worker`

Rollback is low risk because the change is additive and does not require schema rollback.

## Known Limits

- Workflow steps are currently linear and sequential.
- Failed runs persist step state into `context_plan`, but there is no dedicated failed-run UI yet.
- Studio does not yet render workflow steps directly.
