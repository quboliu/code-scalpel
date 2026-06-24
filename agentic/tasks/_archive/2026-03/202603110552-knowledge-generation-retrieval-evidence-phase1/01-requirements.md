# Knowledge Generation Retrieval Evidence Phase 1 Requirements

## Background

The current knowledge-generation pipeline is already operational, but its evidence assembly is still shallow:

- request configuration is persisted
- source analysis job metadata is persisted
- graph insight summary and hotspots may be persisted
- the provider receives one bounded prompt

What is still missing is a stronger evidence substrate. Today the model receives coarse metadata and graph summaries, but it does not receive selected source-code excerpts from the analyzed repository. This limits artifact specificity.

## Goals

- introduce a retrieval/evidence stage before generation
- automatically assemble a small evidence bundle from existing project analysis data plus source archive content
- persist the retrieved evidence into `generation_context_items`
- inject the evidence bundle into provider prompts and deterministic fallback output
- strengthen generation reports so they show evidence coverage, not only coarse data-source labels

## Non-goals

- no multi-turn tool calling
- no planner/executor runtime
- no open-ended agent loop
- no new external vector database
- no schema change if avoidable
- no full UI redesign in this phase

## Inputs

- project metadata
- generation request config
- source analysis job
- graph insight snapshot
- uploaded source archive in object storage for `zip_upload` projects

## Outputs

- retrieval-aware generation execution
- new persisted evidence context items representing source excerpts
- richer generation report coverage for retrieved evidence

## Impacted Areas

- `pkg/generation/`
- `pkg/api/artifact/`
- worker/API construction paths that build the generation processor
- generation report output

## Constraints

- must preserve existing run/artifact APIs
- must degrade safely when source archive or snapshot data is unavailable
- must keep execution bounded and deterministic
- evidence extraction must not require remote model/tool autonomy

## Risks

- retrieving too much source text can bloat prompts and hurt model quality
- zip archive access inside generation execution adds I/O and failure surface
- file path mismatches between graph insights and zip paths can reduce hit rate

## Acceptance Criteria

1. Successful runs persist at least one new evidence-oriented context item when usable source archive evidence is available.
2. Provider-backed prompts include retrieved evidence snippets in bounded form.
3. Deterministic fallback artifacts explicitly show the evidence bundle used.
4. Generation reports show evidence coverage and retrieved snippet provenance.
5. Runs still succeed when retrieval evidence cannot be built; the pipeline must degrade gracefully.
