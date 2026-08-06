# Knowledge Generation Run Controls Phase 1 Requirements

## Background

The generation mainline is now usable end-to-end:

- Studio can create generation runs
- a dedicated generation worker executes runs
- DeepSeek-backed artifacts can be produced
- observability can show generation health and recent runs

However, there is still no control plane around generation run lifecycle:

- users cannot cancel a pending or running run
- users cannot retry a failed or cancelled run without manually re-entering the studio form
- the Studio page shows status but offers no recovery action when a run fails

This makes the generation path operationally incomplete.

## Goals

- add owner-only cancel support for generation runs
- add owner-only retry support that clones a previous run into a fresh pending run
- expose these capabilities through the generation API
- surface cancel/retry actions and failure details in the Studio UI

## Non-Goals

- schema migration
- hard interruption of an in-flight provider HTTP request
- feedback/rating workflow
- artifact revision lineage redesign
- general queue system redesign
- websocket/push updates

## Inputs

- existing `generation_runs`
- existing `generation_artifacts`
- current Studio page and generation API
- current generation worker polling processor

## Outputs

- `cancel` action on eligible runs
- `retry` action that creates a new run from an existing run
- Studio UI controls for these actions
- updated verification and rollout notes

## Impact Scope

- `pkg/api/generation/*`
- `pkg/generation/*`
- Studio frontend
- deployment verification path

## Constraints

- no new tables or columns
- preserve additive API evolution where possible
- keep cancellation semantics honest: best-effort cancellation, not guaranteed mid-request kill
- retry must create a new run instead of mutating old run history

## Risks

- cancelling a running run could race with worker completion and accidentally persist success
- retrying from stale runs could recreate invalid inputs if source job/template references are broken
- UI could expose actions for states that the backend does not actually support

## Risk Controls

- gate cancel by status and ownership on the backend
- teach the worker/orchestrator to honor externally-marked `cancelled` state before persisting success
- restrict retry to terminal runs only
- clone only validated persisted inputs from the prior run

## Acceptance Criteria

1. An owner can cancel a `pending` generation run.
2. An owner can request cancellation for a `running` generation run, and the run does not later overwrite itself back to `success`.
3. An owner can retry a terminal generation run, producing a new `pending` run with equivalent execution inputs.
4. Studio shows cancel/retry actions only when they are valid and refreshes run state after actions complete.
5. A fresh local validation covers cancel, retry, and a successful retried execution.
