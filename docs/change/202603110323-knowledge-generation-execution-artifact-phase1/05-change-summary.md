# Knowledge Generation Execution + Artifact Phase 1 Change Summary

## What changed

- added an API-side background processor for pending generation runs
- added a deterministic snapshot-backed orchestrator that:
  - loads run/template/source job inputs
  - optionally loads persisted graph insight snapshots
  - persists `generation_context_items`
  - renders and persists markdown `generation_artifacts`
  - updates run lifecycle to `success` or `failed`
- added artifact read APIs for project list, detail, and content
- extended Studio to poll artifacts and display the latest artifact content

## Why this change was made

The previous phase only allowed users to submit generation runs. Those runs stayed in `pending`, which meant the Studio path had no real output. This phase closes that gap with a truthful first execution slice that does not pretend LLM support exists.

## Files changed

### New documentation

- `docs/change/202603110323-knowledge-generation-execution-artifact-phase1/01-requirements.md`
- `docs/change/202603110323-knowledge-generation-execution-artifact-phase1/02-current-state.md`
- `docs/change/202603110323-knowledge-generation-execution-artifact-phase1/03-design.md`
- `docs/change/202603110323-knowledge-generation-execution-artifact-phase1/04-verification.md`
- `docs/change/202603110323-knowledge-generation-execution-artifact-phase1/05-change-summary.md`
- `docs/change/202603110323-knowledge-generation-execution-artifact-phase1/06-closure.md`

### Backend

- `pkg/generation/orchestrator.go`
- `pkg/generation/renderer.go`
- `pkg/generation/processor.go`
- `pkg/api/artifact/dto.go`
- `pkg/api/artifact/service.go`
- `pkg/api/artifact/handler.go`
- `pkg/api/router.go`

### Frontend

- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`

## API changes

Added new authenticated read endpoints:

- `GET /api/v1/projects/:id/artifacts`
- `GET /api/v1/artifacts/:id`
- `GET /api/v1/artifacts/:id/content`

These are public interface additions, so this phase should be treated as a moderate-risk API expansion.

## Data changes

- no schema migration
- new rows are now written into:
  - `generation_context_items`
  - `generation_artifacts`
- existing `generation_runs` rows can now transition out of `pending`

## Deployment changes

- no compose file changes
- requires rebuilding and redeploying `server` and `frontend`

## Risk assessment

- API process now owns generation execution, so runaway execution would affect server capacity
- artifact APIs increase read surface and should be monitored for latency
- concurrent API replicas would depend on database row locking to avoid duplicate execution

## Rollback plan

1. remove or disable generation processor startup from `pkg/api/router.go`
2. remove artifact route registration from `pkg/api/router.go`
3. rebuild and redeploy `server` and `frontend`
4. leave additive artifact/context rows in place

## Monitoring recommendations

- watch server CPU and request latency after enabling processor
- watch generation run status distribution for unexpected `failed` spikes
- watch artifact row growth over time

## Known limitations

- no external LLM/provider integration yet
- execution is deterministic and markdown-only in this phase
- artifact content is inline-only for the current implementation
- no retry/regenerate/cancel/export/feedback flows yet
- no browser automation proof for Studio hydration
