# Knowledge Generation Workflow Steps Phase 1 Current State

## Current Execution Visibility

The runtime has only coarse execution visibility:

- `generation_runs.status`
- `started_at`
- `completed_at`
- `error_message`
- final `context_plan`
- final artifact metadata

This is enough to know whether a run succeeded, but not enough to understand where time was spent.

## Current Execution Stages in Code

The orchestrator already has distinct implicit stages:

1. load run execution data
2. parse request config
3. resolve provider/model
4. load graph insight snapshot
5. build retrieval evidence bundle
6. build context items and context plan
7. call provider or deterministic renderer
8. persist context items/artifact/run completion

These stages exist in code but are not persisted as first-class runtime steps.

## Existing Persistence Vehicle

`generation_runs.context_plan` is already JSON and already stores execution metadata such as:

- engine
- provider/model
- source fingerprint
- insight snapshot availability
- retrieval evidence counts

This makes it the best phase-1 persistence target for step records because:

- it already exists
- it is run-scoped
- it is already returned by the generation API
- it avoids introducing a new schema/table immediately

## Existing Reporting Path

Artifact reports are synthesized from:

- generation run
- context plan
- context items
- artifact metadata

This means workflow steps can be surfaced in reports without changing the artifact storage model.

## Main Gaps

- no step start/end timestamps
- no step-level status
- no failing-step identity
- no workflow timeline section in reports
- no explicit distinction between retrieval time and provider generation time
