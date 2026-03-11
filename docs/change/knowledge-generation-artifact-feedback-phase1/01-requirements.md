# Knowledge Generation Artifact Feedback Phase 1 Requirements

## Background

The knowledge-generation mainline is already operational:

- Studio can create generation runs
- generation-worker executes runs
- artifacts are persisted and shown in Studio
- users can cancel and retry runs

The largest remaining product gap is the post-generation loop. After an artifact is produced, the current system does not provide a structured way for users to:

- record quality feedback on the artifact
- request a revision based on that feedback
- inspect artifact iteration lineage

This phase closes that gap with a minimal artifact-centered feedback and revision workflow.

## Goals

- allow an authorized user to submit feedback for an artifact
- allow an authorized user to view feedback already attached to an artifact
- allow an authorized user to create a revision run from an existing artifact
- persist artifact lineage by linking a new artifact to its parent artifact
- expose feedback and revision actions in Studio without breaking the existing run flow

## Non-goals

- automatic prompt optimization from accumulated feedback
- approval workflow or multi-step review process
- publish/export workflow
- hard cancellation semantics redesign
- queue architecture redesign
- artifact diff rendering

## Inputs and Outputs

### Inputs

- artifact id
- feedback payload:
  - `feedback_type`
  - optional `rating`
  - optional `comment`
- revision payload:
  - parent artifact id
  - optional revision note/comment

### Outputs

- persisted `generation_feedback` rows
- artifact feedback list API response
- new generation run created as a revision run
- newly generated artifact linked via `parent_artifact_id`
- Studio feedback and revision UI state

## Scope

### In scope

- backend artifact feedback API
- backend artifact revision run API
- lineage persistence during artifact creation
- frontend Studio integration for feedback submission and revision creation
- artifact response enrichment needed by Studio

### Out of scope

- standalone artifact center page
- feedback analytics in observability
- admin moderation tools
- bulk feedback import/export

## Constraints

- must reuse the existing generation run / generation-worker execution path
- must not require a schema migration because feedback table and artifact parent id already exist
- must preserve current create / cancel / retry behavior
- must follow the repository workflow and produce full change documentation

## Risks

- revision runs may create ambiguous lineage if parent artifact selection is not explicit
- feedback payload quality may be poor if the API accepts unconstrained values
- repeated revisions can create confusing Studio lists if lineage is not surfaced clearly
- revision notes may not improve output quality immediately because provider prompting remains simple

## Acceptance Criteria

1. An authorized user can submit feedback for an artifact and the feedback is persisted in `generation_feedback`.
2. An authorized user can retrieve the feedback list for an artifact.
3. An authorized user can create a revision run from an existing artifact without altering the original run.
4. A revision-generated artifact persists `parent_artifact_id` pointing to the source artifact and increments revision version within the lineage.
5. Studio shows artifact feedback entry, recent feedback, and a revision action for the latest artifact.
6. Existing create / cancel / retry flows continue to work without regression.
