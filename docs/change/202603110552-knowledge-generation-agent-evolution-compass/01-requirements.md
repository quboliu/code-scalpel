# Knowledge Generation Agent Evolution Compass Requirements

## Background

The repository already has a working knowledge-generation mainline:

- Studio can submit generation runs
- `generation-worker` executes runs
- DeepSeek is the preferred provider
- artifacts, feedback, revisions, downloads, and generation reports are available

The next requirement is not to add another isolated feature. The immediate need is to clarify:

1. what the current generation architecture really is
2. whether it already behaves like an agent/tool-calling system
3. how the system could evolve into a controlled agent architecture
4. what the next practical execution step should be

## Goals

- produce one clear compass document for the current architecture
- explain the real execution flow from Studio submission to persisted artifact
- state explicitly whether function calling / tool calling / multi-agent orchestration exists today
- define a phased roadmap from the current pipeline to an agent-capable architecture
- recommend the next highest-value phase

## Non-goals

- implement a new agent runtime in this task
- change any provider integration
- change prompt logic, schema, API, or worker topology
- redesign the Studio page again in this task

## Inputs

- current knowledge-generation implementation under `pkg/api/generation`, `pkg/generation`, and `pkg/api/artifact`
- Studio frontend submission and artifact browsing flow
- existing change documents and closure documents

## Outputs

- a new documentation bundle under `docs/change/202603110552-knowledge-generation-agent-evolution-compass/`
- a dedicated `compass.md` that can act as a handoff and architecture reference

## Impacted Areas

- documentation only

## Constraints

- the description must match the real code, not older design intent
- the roadmap should preserve current working run/artifact contracts
- recommendations should prioritize product usefulness and operational safety over novelty

## Risks

- overstating current capabilities would mislead follow-up phases
- jumping directly to a full agent architecture could add complexity without improving artifact quality
- a roadmap that ignores observability and provenance would weaken the current strengths of the system

## Acceptance Criteria

1. The current execution path is documented from browser action to artifact persistence.
2. The document explicitly states whether multi-turn tool/function calling exists today.
3. The document defines a staged evolution path instead of one large agent rewrite.
4. The document recommends a concrete next phase with rationale.
