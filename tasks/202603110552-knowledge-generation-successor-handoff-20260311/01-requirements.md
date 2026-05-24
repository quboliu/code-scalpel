# Requirements: 202603110552-knowledge-generation-successor-handoff-20260311

## Background

The workspace now contains many completed or partially completed generation-related phases. A successor needs a single handoff package that states:

- current overall goal
- what has already been completed
- what runtime facts are verified
- what should happen next

## Goals

- Persist a concise successor handoff record in the repository.
- Capture current objective, program progress, and next recommended task.
- Point the successor to the highest-value documents and runtime IDs.

## Non-Goals

- No code-path change.
- No deployment change.
- No schema change.

## Inputs

- existing change docs
- current verified run and artifact ids
- current local access and smoke-test facts

## Outputs

- a new successor handoff compass
- standard change documentation for the handoff task

## Constraints

- Must reflect repository reality rather than aspirational plans.
- Must be useful to a new engineer opening the repo later.

## Risks

- The workspace is dirty, so the handoff must avoid implying a clean git baseline.
- Some recent work exists only in local, not-yet-committed state.

## Acceptance Criteria

- handoff states current overall goal clearly
- handoff lists completed phases and key runtime facts
- handoff names the next recommended task
- handoff points to the most relevant closure docs
