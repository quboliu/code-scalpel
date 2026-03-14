# Knowledge Generation Handoff Compass Requirements

## Background

The repository already contains a substantial amount of completed knowledge-generation work across schema, API, worker execution, DeepSeek integration, observability, and run controls.

The next developer needs a compact, reliable handoff document that answers two questions quickly:

- what is the generation mainline doing right now
- what should be built next

## Goals

- produce a single markdown handoff compass for the successor
- summarize the current mainline status without re-reading all phase docs
- state the immediate next recommended development step
- include key file/module pointers and operational caveats

## Non-Goals

- code changes
- schema changes
- deployment changes
- rewriting existing phase documents

## Inputs

- existing `docs/change/*knowledge-generation-*/06-closure.md`
- current repository structure
- most recent validated mainline status

## Outputs

- a successor-facing markdown compass document

## Impact Scope

- documentation only

## Constraints

- must stay consistent with the current repository state
- must be concise enough for quick onboarding
- must identify both current status and next step clearly

## Risks

- the handoff could drift from the actual validated state if it is too speculative
- a vague “next step” could slow the successor down instead of helping

## Risk Controls

- anchor the compass in the latest closure docs
- keep “current state” and “next step” explicit and concrete

## Acceptance Criteria

1. A single markdown handoff compass exists and is easy to locate.
2. It clearly states the current generation mainline capabilities.
3. It clearly states the immediate next recommended development step.
4. It points the successor to the most relevant modules and caveats.
