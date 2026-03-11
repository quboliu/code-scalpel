# Knowledge Generation Artifact Feedback Phase 1 Current State

## Current implementation locations

### Artifact read path

- `pkg/api/artifact/service.go`
- `pkg/api/artifact/handler.go`
- `pkg/api/artifact/dto.go`

Current capabilities:

- list project artifacts
- get artifact detail
- get artifact content

Current gaps:

- no feedback create/list API
- no revision trigger API
- no lineage-aware artifact detail beyond raw `parent_artifact_id`

### Generation run lifecycle

- `pkg/api/generation/service.go`
- `pkg/api/generation/handler.go`
- `pkg/api/generation/dto.go`
- `pkg/generation/processor.go`
- `pkg/generation/orchestrator.go`

Current capabilities:

- create run
- list runs
- get run
- cancel run
- retry terminal run
- execute run in generation-worker / processor

Current gaps:

- no regenerate-from-artifact flow
- no first-class revision metadata in run creation
- artifact persistence always writes `version_no = 1`
- artifact persistence never sets `parent_artifact_id`

### Existing data model support

- `internal/models/generation_feedback.go`
- `scripts/migrations/010_create_generation_feedback.up.sql`
- `internal/models/generation_artifact.go`

Important observation:

- the schema already includes `generation_feedback`
- the artifact model already includes `parent_artifact_id`
- the current codebase does not use either capability in API or UI

### Studio UI

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `web/app/src/lib/api.ts`

Current behavior:

- create generation run
- list latest and recent runs
- cancel and retry runs
- preview latest artifact content
- list recent artifacts

Current gaps:

- no artifact feedback form
- no recent feedback display
- no revision action from an artifact
- no artifact lineage presentation

## Key data flow today

1. Studio creates a generation run.
2. Processor claims a pending run.
3. Orchestrator generates one artifact.
4. Artifact is stored as a draft with `version_no = 1`.
5. Studio shows the latest artifact and recent artifacts.

This means the current system stops at “first artifact produced”.

## Known issues relevant to this phase

- artifact versioning is nominally modeled but not implemented
- retry clones a run, but does not express artifact parent/child lineage
- feedback storage exists only at schema/model level
- Studio can show artifacts, but cannot help the user improve them

## Related upstream and downstream modules

### Upstream dependencies

- existing generation run and artifact persistence
- existing auth and project ownership checks
- existing worker-owned execution path

### Downstream consumers affected

- Studio
- future artifact center page
- future prompt/quality optimization work
- future revision history UI

## Constraints discovered from current code

- the least risky implementation should reuse existing run creation semantics
- revision lineage should be derived from an explicit parent artifact id, not inferred only from run id
- version numbering should be computed transactionally to avoid duplicate lineage versions within a single parent chain
- Studio already polls runs and artifacts, so phase 1 can reuse polling rather than add real-time updates
