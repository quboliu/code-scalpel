# Knowledge Generation Workflow Steps Phase 1 Requirements

## Background

The retrieval-evidence phase is now working, but the generation runtime still behaves like one opaque execution block from an observability standpoint.

Today we can see:

- run-level status
- final artifact
- persisted context items
- generation report

What is still missing is step-aware execution visibility. When something is slow or degraded, operators and users still have to infer whether the time was spent in:

- loading context
- retrieving evidence
- calling the provider
- persisting results

## Goals

- make the generation runtime step-aware
- persist step execution details in a backward-compatible way
- expose step timing/status in generation reports
- preserve the current worker-owned execution model

## Non-goals

- no new agent loop
- no tool-calling runtime
- no new database table in phase 1 if avoidable
- no major Studio UI redesign in this phase

## Inputs

- current orchestrator execution stages
- existing `generation_runs.context_plan`
- existing generation report synthesis

## Outputs

- persisted workflow step records for each successful or failed run
- report-visible step timeline
- clearer runtime provenance for retrieval and generation stages

## Impacted Areas

- `pkg/generation/`
- `pkg/api/artifact/`
- possibly observability/read models if additive exposure is needed

## Constraints

- must preserve existing APIs and run lifecycle semantics
- should avoid schema change in phase 1 unless clearly necessary
- step recording must not make successful runs materially less reliable

## Risks

- step recording can become noisy if it is too fine-grained
- failure handling must still persist useful step data
- if steps are only in JSON, querying them operationally is weaker than dedicated tables

## Acceptance Criteria

1. Successful runs persist a step timeline into `context_plan`.
2. Failed runs persist the latest available step timeline and failing step.
3. Generation reports include a workflow steps section with step status and duration.
4. Retrieval and provider generation appear as distinct workflow steps.
5. Existing run/artifact APIs remain compatible.
