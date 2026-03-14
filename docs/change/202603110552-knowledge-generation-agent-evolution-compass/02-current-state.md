# Knowledge Generation Agent Evolution Compass Current State

## Current Runtime Shape

The current runtime is a provider-backed generation pipeline, not an agent runtime.

Observed flow:

1. Studio submits a generation run.
2. API validates project/template/source job and persists a `pending` run.
3. `generation-worker` polls and claims the next pending run.
4. `pkg/generation.Orchestrator` loads execution inputs.
5. Orchestrator builds bounded context and prompt payloads.
6. Orchestrator either:
   - calls DeepSeek once, or
   - falls back to deterministic rendering
7. Context items, artifact, and final run state are persisted.
8. Studio polls and refreshes run/artifact/report state.

## Key Code Path

### Browser and API

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
  - creates generation runs
  - polls runs/artifacts
  - triggers feedback/revision/report/download actions
- `web/app/src/lib/api.ts`
  - browser-side API client
- `pkg/api/generation/service.go`
  - validates submission inputs and creates `generation_runs`

### Worker Execution

- `pkg/generation/processor.go`
  - polling loop
  - claim pending run
  - mark running / success / failed / cancelled
- `pkg/generation/orchestrator.go`
  - loads run, template, project, source job, insight snapshot
  - decides execution provider
  - generates artifact
  - persists context items and artifact

### Model Execution

- `pkg/generation/provider.go`
  - minimal provider abstraction
- `pkg/generation/deepseek.go`
  - one non-streaming `/chat/completions` call
- `pkg/generation/prompt.go`
  - system/user prompt assembly
- `pkg/generation/renderer.go`
  - deterministic fallback rendering
  - context item construction

### Artifact Delivery

- `pkg/api/artifact/service.go`
  - artifact listing/content/download
  - generation report synthesis
  - feedback and revision entrypoints

## Data Sources Used Today

Current generation relies on persisted, precomputed inputs:

- project metadata
- template metadata and selected template version
- generation request config
- source analysis job metadata
- source fingerprint
- persisted graph insight snapshot
- optional parent artifact lineage for revisions

The model does not fetch new information during generation. All retrieval happens before the provider call.

## What Does Not Exist Today

The current runtime does not implement:

- multi-turn tool calling
- provider-side function calling
- planner/executor loops
- critique/revise loops inside one run
- agent memory beyond persisted run/request/context records
- runtime graph queries or file retrieval initiated by the model itself

## Current Strengths

- simple and explainable execution path
- strong provenance because context inputs are persisted
- predictable operational boundary through `generation-worker`
- fallback path remains available
- artifact/report/feedback/revision flow already exists

## Current Limitations

- context selection is static and bounded before generation
- one run typically means one provider completion
- no selective retrieval after the first draft starts
- no structured tool execution governance
- no internal evaluation pass for artifact quality

## Upstream / Downstream Considerations

- Upstream dependency: source analysis and graph insight persistence must remain healthy.
- Downstream dependency: Studio and artifact report UI assume a single completed artifact per run lifecycle.
- Observability is run-oriented today, not step-oriented.
