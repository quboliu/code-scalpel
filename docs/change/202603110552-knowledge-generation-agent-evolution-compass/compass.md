# Knowledge Generation Agent Evolution Compass

## Executive Summary

The current system is a working provider-backed generation pipeline, not a full agent runtime.

Today the mainline is:

`Studio -> generation run -> generation-worker -> orchestrator -> DeepSeek single completion or deterministic fallback -> artifact/report/feedback/revision`

That architecture is already useful and operationally understandable. The next bottleneck is not “lack of agents.” The bottleneck is that context and evidence selection are still too static before generation starts.

## Current Architecture

### Runtime Diagram

```text
User in Studio
  -> create generation run
API
  -> validate project/template/source job/request_config
  -> write generation_runs(status=pending)
generation-worker
  -> poll queue
  -> claim run and mark running
Orchestrator
  -> load project/template/version/source job
  -> load graph insight snapshot
  -> build context items and context plan
  -> choose execution provider
     -> DeepSeek: one chat completion
     -> rule-based: deterministic fallback renderer
  -> persist generation_context_items
  -> persist generation_artifact
  -> mark run success/failed/cancelled
Studio
  -> poll runs, artifacts, content, report, feedback
```

### Current Data Inputs

Generation currently uses preassembled, persisted inputs:

- project metadata
- template + template version
- generation request config
- source analysis job
- source fingerprint
- graph insight snapshot
- parent artifact lineage when creating revisions

### What Exists Today

- worker-owned generation execution
- provider selection between DeepSeek and deterministic fallback
- persisted context items and context plan
- artifact downloads
- generation reports listing data sources
- feedback and revision flow

### What Does Not Exist Today

- no multi-turn function calling
- no provider tool calls
- no planner/executor runtime
- no model-driven retrieval loop
- no draft-review-revise loop inside one run

One model-backed artifact generation today is effectively:

`bounded context assembly -> one provider completion -> persist result`

## Why This Matters

This distinction is important because the system already has two strong qualities that should not be thrown away:

1. provenance is relatively strong
2. execution is operationally simple enough to debug

A rushed jump to a full agent runtime would increase failure surface, latency, and observability complexity before the system has better evidence retrieval.

## Evolution Roadmap

### Phase R1 - Retrieval and Evidence Substrate

Target:

- improve what evidence is assembled before generation

Add:

- typed evidence bundles
- ranked source snippets and graph-derived findings
- richer context selection logic
- evidence coverage reflected in generation reports

Keep:

- single generation completion
- current worker/orchestrator lifecycle

Why first:

- artifact quality is currently more constrained by evidence packaging than by lack of agent autonomy

### Phase W1 - Step-Oriented Workflow Runtime

Target:

- make the runtime step-aware rather than one opaque execute call

Add:

- workflow steps such as `prepare_context`, `retrieve_evidence`, `generate_draft`, `persist_artifact`
- per-step status/timing/error tracking
- step-aware observability and reporting

Why second:

- this creates the execution substrate needed for controlled future tool use

### Phase A1 - Bounded Tool-Using Agent Loop

Target:

- let the model request more evidence through a small approved toolset

Possible tools:

- graph query
- file/snippet retrieval
- artifact lineage lookup

Guardrails:

- fixed max turns
- explicit tool allowlist
- persisted transcript and provenance
- bounded timeout/failure semantics

Why third:

- tool use only becomes valuable once the retrieval substrate and workflow visibility exist

### Phase A2 - Multi-pass Quality Loop

Target:

- separate drafting from review and refinement

Add:

- draft pass
- critique pass
- revision pass

This should only happen after A1 proves the extra runtime complexity improves output quality materially.

## Recommended Next Step

The next task should be:

**`202603110552-knowledge-generation-retrieval-evidence-phase1`**

Scope recommendation:

- improve evidence packaging before generation
- expand generation report to show evidence coverage more explicitly
- keep the run/artifact contracts stable
- do not introduce open-ended agent loops yet

## Why This Is the Right Next Step

Because the current problem is not that the model lacks autonomy. The current problem is that once a run starts, the model can only see the static context that the system packed in advance.

Better evidence assembly will improve:

- artifact quality
- report credibility
- future tool design
- future agent observability

without breaking the current working mainline.
