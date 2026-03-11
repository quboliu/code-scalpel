# Knowledge Generation Workflow Steps Phase 1 Design

## Candidate Options

### Option A - Add a dedicated `generation_run_steps` table

Pros:

- strongest queryability
- best long-term analytics foundation

Cons:

- schema change
- more implementation surface immediately
- higher migration and rollback cost

### Option B - Persist step timeline inside `generation_runs.context_plan`

Pros:

- no schema change
- smallest phase-1 implementation
- naturally attached to one run
- directly reusable in artifact reports

Cons:

- weaker SQL queryability
- step analytics stay limited until a later phase

### Option C - Only log steps to worker logs

Pros:

- smallest engineering effort

Cons:

- not available through product/report surfaces
- poor provenance for users
- not enough for the roadmap goal

## Chosen Approach

Choose Option B.

Phase 1 will record a bounded workflow step timeline in `generation_runs.context_plan`.

## Step Model

Each step record should contain:

- `key`
- `label`
- `status`
- `started_at`
- `completed_at`
- `duration_ms`
- `error`
- optional `meta`

Phase-1 step set:

- `prepare_context`
- `retrieve_evidence`
- `generate_artifact`
- `persist_artifact`

## Runtime Design

Introduce a lightweight step recorder in `pkg/generation`:

- starts a step
- marks success/failure
- attaches optional step metadata
- exports final timeline as JSON-ready payload

Orchestrator will:

1. start `prepare_context`
2. include load/parse/provider/snapshot preparation work in that step
3. start `retrieve_evidence`
4. start `generate_artifact`
5. start `persist_artifact`
6. persist final steps into `context_plan`

On failure:

- the failing step is marked `failed`
- completed prior steps remain `success`
- incomplete later steps remain absent
- the latest step timeline is still persisted on the run

## Report Design

Artifact reports will add a `Workflow Steps` section that lists:

- step label
- status
- duration
- error if present

The report response should also expose additive structured `workflow_steps`.

## Compatibility Impact

- no schema change
- no breaking API change
- additive JSON in `context_plan`
- additive report response field

## Rollback Plan

1. remove step recorder and orchestrator step wiring
2. remove report step rendering
3. rebuild and redeploy server/worker

## Validation Plan

- `go test -buildvcs=false ./...`
- `npm --prefix web/app run build`
- create a fresh generation run
- verify `context_plan.steps` contains the expected timeline
- verify report includes `workflow_steps`
- force or observe at least one degraded/failing path if feasible, otherwise verify failure persistence by implementation inspection
