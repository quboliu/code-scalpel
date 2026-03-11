# Knowledge Generation Run API Phase 1 - Design

## Candidate options

### Option A: implement full generation execution now

Pros:

- one larger user-visible milestone

Cons:

- expands into orchestrator, model adapter, artifact persistence, and validation
- much higher risk and verification cost
- current environment is not ready to claim real generation safely

### Option B: implement generation-run persistence and query APIs first

Pros:

- establishes the correct parent entity for all later execution work
- keeps validation in the backend
- unblocks the next Studio integration step without faking execution

Cons:

- the run will remain `pending` until execution plumbing is added

## Selected approach

Choose Option B.

This phase will implement:

- `POST /api/v1/projects/:id/generation/runs`
- `GET /api/v1/projects/:id/generation/runs`
- `GET /api/v1/generation/runs/:id`

This phase will not implement:

- execution worker/orchestrator
- artifact creation
- retry/regenerate/cancel endpoints

## API design

### Create request

Required fields:

- `mode`: `document` or `diagram`
- `target_kind`
- `template_id`
- `template_version_id`

Optional fields:

- `source_job_id`
- `output_language`
- `model_provider`
- `model_name`
- `request_config`

### Create behavior

Server workflow:

1. validate authenticated user access to the project
2. resolve the template and confirm visibility to the same user
3. validate that the template version belongs to the selected template
4. resolve the source analysis job
   - if `source_job_id` is provided: require the job to belong to the project and be `success`
   - otherwise: auto-select the latest successful analysis job for the project
5. require a non-empty source fingerprint from the resolved job
6. create `generation_runs` with:
   - `status = pending`
   - copied `source_job_id`
   - copied `source_fingerprint`
   - `context_plan = {}`
   - normalized `request_config`

## Response design

### List/detail payloads

Return:

- generation run core fields
- compact template summary
- compact source job summary

Do not return yet:

- context items
- artifacts

Reason:

- those tables are not populated in this phase

## Validation rules

- only project owner may create generation runs
- project owner or public-project viewer may read run detail/list
- template must be visible to the requester according to existing template rules
- template version must belong to the selected template
- source analysis job must belong to the same project
- source analysis job must be `success`
- source fingerprint must be non-empty

## Data structure notes

- `request_config` stays as raw JSON payload stored in `jsonb`
- `context_plan` is initialized as an empty JSON object
- `output_language` defaults to `zh`

## Compatibility impact

- additive backend change only
- no schema changes in this phase
- no deployment-config changes

## Rollback plan

1. remove `pkg/api/generation`
2. remove route registration from `pkg/api/router.go`
3. rebuild and redeploy `server`

## Verification plan

- `go test -buildvcs=false ./...`
- API smoke:
  - create a generation run against an existing project/template/version/source job
  - list runs for that project
  - fetch the created run by ID
  - verify invalid source job or template-version combinations are rejected

## Known limitations after this phase

- runs will remain `pending`
- no execution logs or progress updates exist yet
- Studio frontend still needs a follow-up change to submit and poll these APIs
- artifact APIs still do not exist
