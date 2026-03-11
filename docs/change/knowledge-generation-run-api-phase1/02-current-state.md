# Knowledge Generation Run API Phase 1 - Current State

## Current implementation locations

- template APIs already exist in `pkg/api/template`
- analysis job APIs already exist in `pkg/api/job`
- generation run schema already exists in:
  - `internal/models/generation_run.go`
  - `scripts/migrations/007_create_generation_runs.up.sql`
- Studio frontend already exists in:
  - `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`

## Current code paths relevant to this change

### Project access

- `pkg/api/project/service.go`
- project ownership/public-visibility checks are already the baseline access pattern

### Analysis job creation and source fingerprint

- `pkg/api/job/service.go`
- current source fingerprint is derived from the uploaded ZIP object metadata
- successful analysis jobs persist the source fingerprint in `jobs.commit_hash`

### Template access and version loading

- `pkg/api/template/service.go`
- template visibility rules are already implemented there:
  - owned templates
  - public templates
  - no `system` writes in the current phase

## Data flow today

Current Studio flow:

1. frontend loads project data
2. frontend loads templates
3. frontend loads selected template and template version preview
4. user can configure generation intent text
5. submission is blocked because no generation API exists

Current analysis-source flow:

1. upload ZIP to object storage
2. confirm upload
3. create analysis job
4. job stores source fingerprint in `jobs.commit_hash`

## Known gaps

- there is no `pkg/api/generation`
- router does not expose generation routes
- Studio cannot persist a generation request
- there is no server-side selection rule for `source_job_id`
- there is no generation-run list/detail endpoint for future polling
- no artifact relationship can be surfaced yet because run detail APIs do not exist

## Related modules and tables

### Modules

- `pkg/api/project`
- `pkg/api/job`
- `pkg/api/template`
- `pkg/storage/s3`

### Tables

- `projects`
- `jobs`
- `templates`
- `template_versions`
- `generation_runs`

## Upstream and downstream impact

### Upstream dependencies

- authenticated user context
- project ownership/access
- prior analysis jobs for source selection
- template/template version metadata

### Downstream consumers

- Studio submit flow in the frontend
- future run polling UI
- future orchestrator/worker execution
- future artifact APIs

## Current risks that motivate this phase

- the frontend can configure a run but cannot persist user intent
- without generation-run metadata, later artifact and execution work has no stable parent entity
- if source job selection remains implicit in the frontend, validation will fragment across clients instead of staying in the backend
