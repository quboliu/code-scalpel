# Knowledge Generation Run Controls Phase 1 Design

## Candidate options

### Option A - Mutate the existing run for retry

Pros:

- fewer new rows

Cons:

- destroys execution history
- breaks artifact/context lineage
- makes observability ambiguous

### Option B - Create a fresh run for retry and keep old run immutable

Pros:

- preserves history
- aligns with existing run/artifact model
- simple to reason about operationally

Cons:

- additional row per retry

### Option C - Add explicit cancel-request intermediate state

Pros:

- more expressive lifecycle

Cons:

- requires schema and broader UI/worker changes
- larger scope than needed for phase 1

## Chosen approach

- choose Option B for retry
- use the existing `cancelled` state directly rather than adding a new intermediate state

## API design

Add two owner-only endpoints:

- `POST /api/v1/generation/runs/:id/cancel`
- `POST /api/v1/generation/runs/:id/retry`

Response shape:

- both return the resulting run resource
- `cancel` returns the updated original run
- `retry` returns the newly created run

## Backend behavior

### Cancel

Allowed statuses:

- `pending`
- `running`

Behavior:

- update status to `cancelled`
- set `completed_at`
- preserve existing `started_at` if present
- do not delete already-created records

Worker/orchestrator support:

- add a cancellation guard before heavy execution starts
- add another guard before persisting success/artifact state
- if a run is already `cancelled`, execution exits without converting it back to `success` or `failed`

### Retry

Allowed source statuses:

- `success`
- `failed`
- `cancelled`

Behavior:

- load the original run with ownership check
- validate that referenced template/template version/source job are still usable
- create a new `pending` run with copied fields:
  - mode
  - target_kind
  - template_id
  - template_version_id
  - source_job_id
  - source_fingerprint
  - model_provider
  - model_name
  - output_language
  - request_config
- reset lifecycle fields:
  - status = `pending`
  - context_plan = `{}`
  - error_message = `""`
  - started_at = nil
  - completed_at = nil

## Frontend design

Studio changes:

- show failure error text when latest run has `error_message`
- show `Cancel` button for `pending` or `running`
- show `Retry` button for `success`, `failed`, or `cancelled`
- after mutation success, invalidate run/artifact queries
- when retry succeeds, show a success notice and let polling pick up the new run

## Compatibility impact

- additive API only
- no schema change
- no observability contract change required

## Rollback plan

1. remove cancel/retry endpoints from generation handler/service
2. remove worker/orchestrator cancellation guards
3. remove Studio action buttons
4. redeploy server, generation-worker, and frontend

## Validation plan

- `go test -buildvcs=false ./...`
- `npm run build`
- redeploy `server`, `generation-worker`, and `frontend`
- create a fresh run and cancel it while still `pending` or `running`
- verify cancelled run does not end as `success`
- retry a terminal run and verify a new run id is created
- verify the retried run can complete successfully and produce an artifact
