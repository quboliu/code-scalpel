# 202603110552-artifact-delivery-and-generation-report-phase1 Current State

## Current implementation locations

- Artifact HTTP routes:
  - `pkg/api/artifact/handler.go`
- Artifact business logic:
  - `pkg/api/artifact/service.go`
- Artifact DTOs:
  - `pkg/api/artifact/dto.go`
- Artifact storage model:
  - `internal/models/generation_artifact.go`
- Generation provenance inputs:
  - `internal/models/generation_run.go`
  - `internal/models/generation_context_item.go`
  - `pkg/generation/renderer.go`
  - `pkg/generation/orchestrator.go`
- Frontend Studio view:
  - `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`

## Key code paths

### Artifact display

- Studio lists artifacts via `GET /projects/:id/artifacts`
- Latest artifact content loads via `GET /artifacts/:id/content`
- Artifact content currently returns inline content metadata only; it does not expose a direct download action

### Provenance capture

- Each generation run persists:
  - `request_config`
  - `context_plan`
  - `source_fingerprint`
  - template + source job references
- Each generation run also persists `generation_context_items` such as:
  - `request_config`
  - `analysis_job`
  - optional graph insight summary/hotspots

### Missing capabilities

- No artifact download endpoint
- No generation report endpoint
- No dedicated report rendering in Studio
- No download flow in frontend API client

## Known issues relevant to this task

- Provenance data is already available, but only as raw metadata spread across run/context records
- Users cannot extract the artifact body from the product without manual copy/paste
- Users cannot audit which evidence classes were used for a specific artifact generation

## Related modules/config/storage

- Artifact storage:
  - `inline_content`
  - `object_key`
- S3 client already supports download methods:
  - `Download`
  - `GetPresignedDownloadURL`

## Upstream/downstream impact

- Backend route surface under `/api/v1/artifacts/*`
- Studio artifact inspection workflow
- Future external sharing/export workflows can reuse the new download/report primitives
