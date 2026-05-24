# Knowledge Generation Artifact Feedback Phase 1 Design

## Candidate options

### Option A: feedback only

Pros:

- smallest backend change
- low UI complexity

Cons:

- does not close the revision loop
- does not use artifact lineage fields
- leaves the main product gap only partially solved

### Option B: run-scoped regenerate only

Pros:

- easy to implement by cloning an existing run

Cons:

- revision intent stays detached from the artifact the user is judging
- does not make `parent_artifact_id` meaningful
- weak product semantics

### Option C: artifact-scoped feedback + artifact-scoped revision

Pros:

- aligns with the actual user mental model after output is generated
- reuses current execution flow
- activates both dormant schema capabilities: feedback and lineage
- can be implemented without schema changes

Cons:

- requires touching artifact API, generation service, orchestrator, and Studio

## Selected option

Option C.

Reason:

The mainline gap is explicitly post-artifact. The natural object for both user feedback and revision is the artifact, not the run in isolation.

## Functional design

### 1. Artifact feedback API

Add artifact-scoped endpoints:

- `POST /api/v1/artifacts/:id/feedback`
- `GET /api/v1/artifacts/:id/feedback`

Behavior:

- only authorized users can read/write feedback
- feedback payload allows:
  - `feedback_type`
  - optional `rating`
  - optional `comment`
- allowed `feedback_type` values in phase 1:
  - `useful`
  - `inaccurate`
  - `incomplete`
  - `broken_format`
  - `needs_revision`

Validation:

- at least one of `rating` or non-empty `comment` or a valid `feedback_type` must be present
- rating must be 1-5 when provided

### 2. Artifact revision API

Add artifact-scoped revision endpoint:

- `POST /api/v1/artifacts/:id/revisions`

Behavior:

- creates a new pending generation run by cloning the parent artifact's source run
- stores revision intent into the new run `request_config`
- keeps original run and artifact immutable

Revision request payload:

- optional `comment`

Revision request_config merge keys:

- `parent_artifact_id`
- `revision_comment`
- `revision_requested_from` = `artifact`

### 3. Lineage persistence

During artifact persistence in orchestrator:

- inspect `request_config.parent_artifact_id`
- when present:
  - verify the parent artifact belongs to the same project
  - set `parent_artifact_id`
  - compute `version_no` as `parent.version_no + 1`
- when absent:
  - keep `version_no = 1`

Phase 1 lineage rule:

- single-parent linear lineage only
- version increments from direct parent

### 4. API response enrichment

Artifact responses should include:

- current artifact feedback count
- latest feedback entries needed by Studio

Phase 1 simplification:

- detail/list endpoints can continue returning artifact core data
- Studio fetches feedback through a dedicated artifact feedback endpoint

This keeps changes small and avoids overloading the artifact list payload.

### 5. Studio UX

On the latest artifact card:

- show a small feedback form
- allow choosing feedback type
- optional rating
- optional comment
- submit feedback
- allow “Create Revision” action with optional revision note
- show recent feedback items for the latest artifact
- show artifact version and parent linkage hint when available

For recent artifacts:

- show version number
- show “revision of previous artifact” hint when `parent_artifact_id` exists

## File changes

### Backend

- `pkg/api/artifact/dto.go`
- `pkg/api/artifact/handler.go`
- `pkg/api/artifact/service.go`
- `pkg/api/generation/service.go`
- `pkg/api/router.go`
- `pkg/generation/orchestrator.go`

### Frontend

- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`

## Compatibility impact

- no database schema change
- existing artifact and generation APIs remain backward-compatible
- one new artifact API surface is added
- revision runs remain normal generation runs, so worker/observability semantics remain compatible

## Rollback plan

If the phase must be rolled back:

1. remove the new artifact feedback and revision endpoints from router
2. revert Studio feedback/revision UI
3. revert orchestrator lineage persistence logic

Data rollback notes:

- persisted feedback rows can remain; they are additive
- persisted `parent_artifact_id` values can remain; they do not break existing readers

## Verification plan

- run `go test -buildvcs=false ./...`
- run `npm run build`
- create a generation run and wait for a successful artifact
- submit artifact feedback and confirm row persistence / API visibility
- create a revision from that artifact and confirm:
  - new run is `pending` then terminal
  - new artifact has `parent_artifact_id`
  - new artifact `version_no` is incremented
- verify Studio shows feedback and revision controls for latest artifact
