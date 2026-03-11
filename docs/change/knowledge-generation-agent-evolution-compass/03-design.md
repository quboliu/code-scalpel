# Knowledge Generation Agent Evolution Compass Design

## Candidate Options

### Option A - Keep the current one-shot pipeline and only refine prompts

Pros:

- smallest change surface
- preserves current simplicity
- low operational risk

Cons:

- artifact quality improvements are bounded by preselected context
- cannot adapt retrieval based on partial output gaps
- does not unlock tool-aware generation

### Option B - Jump directly to a full agent runtime

Pros:

- highest theoretical flexibility
- enables tool calling, planning, critique, and revision loops

Cons:

- large architecture jump
- much higher observability and failure-handling complexity
- easy to lose the current provenance clarity
- high risk of building orchestration before retrieval/tools are worth it

### Option C - Evolve in controlled phases: retrieval substrate -> stepped workflow -> bounded agent loop

Pros:

- preserves current stable mainline
- introduces only one new execution concern at a time
- keeps provenance and reports first-class
- allows each phase to be validated by artifact quality improvement

Cons:

- requires discipline across multiple phases
- does not deliver a flashy “full agent” headline immediately

## Chosen Approach

Choose Option C.

The current system should evolve through three architecture layers rather than a single rewrite.

## Current Architecture Diagram

```text
Browser Studio
  -> POST /projects/:id/generation/runs
API service
  -> validate template/source job/request_config
  -> persist generation_runs(status=pending)
generation-worker
  -> poll pending runs
  -> claim one run
Orchestrator
  -> load project/template/source job/graph snapshot
  -> build context items + context plan
  -> choose provider
     -> DeepSeek single completion
     -> or deterministic fallback
  -> persist generation_context_items
  -> persist generation_artifacts
  -> update generation_runs(status=success|failed|cancelled)
Studio
  -> poll runs/artifacts/report/feedback
```

## Evolution Roadmap

### Phase R1 - Retrieval and Evidence Substrate

Goal:

- improve context selection before touching agent loops

Add:

- explicit retrieval stage per run
- typed evidence bundles
- ranked source snippets / graph findings / file excerpts
- provenance expansion in generation reports

Keep:

- single final provider completion
- existing run/artifact/report contracts

Expected benefit:

- better artifact quality from better evidence packaging
- clearer explanation of what data actually influenced output

### Phase W1 - Step-Oriented Workflow Runtime

Goal:

- turn the current opaque “one execute function” into observable workflow steps

Add:

- workflow step records such as:
  - `prepare_context`
  - `retrieve_evidence`
  - `generate_draft`
  - `post_process`
  - `persist_artifact`
- per-step timing/status/error reporting
- step-aware observability and generation report sections

Keep:

- no open-ended model tool autonomy yet
- retrieval is still system-owned, not model-initiated

Expected benefit:

- better operations and debuggability
- clean execution seam for future bounded tools

### Phase A1 - Bounded Tool-Using Agent Loop

Goal:

- allow the model to request additional evidence within a tightly controlled loop

Add:

- tool schema and dispatcher
- explicit max-turn policy
- approved tools only, such as:
  - graph insight query
  - artifact lineage lookup
  - file/snippet retrieval from persisted analysis outputs
- step transcript persistence
- tool-use provenance in generation reports

Keep:

- one orchestrator-owned loop
- bounded iterations
- deterministic failure and timeout policy

Expected benefit:

- model can fill evidence gaps discovered during drafting
- improved precision without opening a general autonomous runtime

### Phase A2 - Multi-pass Generation Quality Loop

Goal:

- separate draft generation from review and refinement

Add:

- draft step
- critic/reviewer step
- revision step
- policy checks for unsupported claims or weak sourcing

This phase should come only after A1 proves that bounded tools improve output quality enough to justify the added runtime complexity.

## What the Next Phase Should Be

The next recommended phase is **R1 - Retrieval and Evidence Substrate**, not an agent runtime.

Reasoning:

1. The current bottleneck is context quality, not orchestration flexibility.
2. Today the model can only use what was packed into one prompt ahead of time.
3. Without better evidence packaging, adding tool loops will mostly add latency and debugging cost.
4. Retrieval/evidence improvements preserve the current explainable pipeline and strengthen reports.

## Compatibility Impact

- this task is documentation only
- the proposed roadmap intentionally preserves current API and artifact contracts through R1 and W1

## Rollback Plan

1. remove this documentation bundle
2. remove the companion `compass.md`

## Validation Plan

- verify the documented current architecture against current code paths
- verify that recommended future phases do not contradict existing closures and operational constraints
