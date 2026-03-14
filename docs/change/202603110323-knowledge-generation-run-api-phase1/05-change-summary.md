# Knowledge Generation Run API Phase 1 - Change Summary

## What changed

- added a new backend domain package: `pkg/api/generation`
- added project-scoped generation run creation
- added project-scoped generation run listing
- added generation run detail retrieval
- added backend validation for:
  - project access
  - template visibility
  - template version ownership of template
  - source analysis job selection and status
  - source fingerprint presence
- registered generation routes in the main API router

## Why this change was made

- the Studio frontend already has a configuration surface but cannot persist user intent
- the knowledge generation domain needs a stable run entity before execution and artifacts can exist
- source snapshot selection must be enforced server-side rather than left implicit in the client

## Files changed

- `pkg/api/generation/dto.go`
- `pkg/api/generation/handler.go`
- `pkg/api/generation/service.go`
- `pkg/api/router.go`
- `docs/change/202603110323-knowledge-generation-run-api-phase1/01-requirements.md`
- `docs/change/202603110323-knowledge-generation-run-api-phase1/02-current-state.md`
- `docs/change/202603110323-knowledge-generation-run-api-phase1/03-design.md`
- `docs/change/202603110323-knowledge-generation-run-api-phase1/04-verification.md`
- `docs/change/202603110323-knowledge-generation-run-api-phase1/05-change-summary.md`
- `docs/change/202603110323-knowledge-generation-run-api-phase1/06-closure.md`

## Interface changes

New endpoints:

- `POST /api/v1/projects/:id/generation/runs`
- `GET /api/v1/projects/:id/generation/runs`
- `GET /api/v1/generation/runs/:id`

## Data and config impact

- no new migrations in this phase
- no config changes
- runtime now writes to and reads from the existing `generation_runs` table

## Rollback

- remove `pkg/api/generation`
- remove generation route registration from `pkg/api/router.go`
- rebuild and redeploy `server`

## Known limitations

- generation runs remain `pending`; no execution engine is attached yet
- no `context_items` or `artifacts` are returned because those downstream phases are not implemented
- retry/regenerate/cancel endpoints are still missing
- Studio frontend still needs a follow-up change to submit to these APIs and poll run state
