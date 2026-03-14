# Knowledge Generation Artifact Feedback Phase 1 Change Summary

## What changed

This phase added a minimal post-artifact workflow:

- artifact feedback create/list API
- artifact-triggered revision run creation API
- lineage-aware artifact persistence in the generation orchestrator
- Studio feedback and revision UI for the latest artifact

## Why it changed

The knowledge-generation mainline already produced usable artifacts, but stopped after first output. This phase closes the next product gap by letting users evaluate an artifact and request a follow-up revision from that artifact.

## Files changed

### Change documents

- `docs/change/202603110552-knowledge-generation-artifact-feedback-phase1/01-requirements.md`
- `docs/change/202603110552-knowledge-generation-artifact-feedback-phase1/02-current-state.md`
- `docs/change/202603110552-knowledge-generation-artifact-feedback-phase1/03-design.md`
- `docs/change/202603110552-knowledge-generation-artifact-feedback-phase1/04-verification.md`
- `docs/change/202603110552-knowledge-generation-artifact-feedback-phase1/05-change-summary.md`
- `docs/change/202603110552-knowledge-generation-artifact-feedback-phase1/06-closure.md`

### Backend

- `pkg/api/generation/service.go`
- `pkg/api/artifact/dto.go`
- `pkg/api/artifact/handler.go`
- `pkg/api/artifact/service.go`
- `pkg/api/router.go`
- `pkg/generation/orchestrator.go`

### Frontend

- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`

## Interface changes

Added API routes:

- `GET /api/v1/artifacts/:id/feedback`
- `POST /api/v1/artifacts/:id/feedback`
- `POST /api/v1/artifacts/:id/revisions`

Existing routes remain unchanged.

## Configuration / schema / data changes

- no configuration change
- no schema migration
- additive data usage of existing tables and columns:
  - `generation_feedback`
  - `generation_artifacts.parent_artifact_id`

## Rollback need

- rollback is available by reverting the added routes, service logic, orchestrator lineage logic, and Studio UI
- persisted feedback rows and parent artifact links are additive and do not block rollback of application code

## Known limitations

- no live smoke verification was executed in this pass
- revision version numbering is parent-based and assumes the normal linear revision workflow from the latest artifact
- no artifact diff, approval, publish, or export flow was added
