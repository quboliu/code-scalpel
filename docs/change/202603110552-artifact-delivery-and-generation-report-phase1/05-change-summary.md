# 202603110552-artifact-delivery-and-generation-report-phase1 Change Summary

## What changed

- Added artifact download API
- Added generation report retrieval API
- Added generation report download API
- Added artifact-service logic to synthesize a provenance report from:
  - generation run metadata
  - generation context items
  - source analysis job metadata
  - context plan
  - revision lineage metadata
- Added Studio UI actions to:
  - download artifact
  - download generation report
  - inspect the latest artifact generation report inline

## Why

- Users need a direct way to extract generated outputs without manual copy/paste
- Users also need a concise audit trail showing which data sources fed the generation result

## Files changed

- `pkg/api/artifact/dto.go`
- `pkg/api/artifact/service.go`
- `pkg/api/artifact/handler.go`
- `pkg/api/router.go`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `docs/change/202603110552-artifact-delivery-and-generation-report-phase1/*`

## Interface/config/data changes

- Added routes:
  - `GET /api/v1/artifacts/:id/download`
  - `GET /api/v1/artifacts/:id/report`
  - `GET /api/v1/artifacts/:id/report/download`
- No config change
- No database migration

## Rollback

- Revert the new artifact routes and report-generation helpers
- Revert the Studio download/report UI additions
- Restart `server` and `frontend`

## Known limitations

- Report content is derived on demand and not version-persisted separately
- This phase only adds single-file download for artifact/report, not bundled export packaging
