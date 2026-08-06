# Knowledge Generation Retrieval Evidence Phase 1 Current State

## Current Generation Evidence

The current generation pipeline already persists context items, but they are coarse-grained:

- `request_config`
- `analysis_job`
- `graph_insights_summary`
- `graph_hotspots`

These are useful for provenance, but they do not provide concrete repository excerpts to the generation provider.

## Current Code Path

### Generation runtime

- `pkg/generation/orchestrator.go`
  - loads run/project/template/source job/graph snapshot
  - builds context items
  - executes provider or deterministic fallback
- `pkg/generation/prompt.go`
  - builds one system prompt and one user prompt
- `pkg/generation/renderer.go`
  - persists context items
  - renders deterministic fallback artifact

### Source archive access

- `pkg/api/files/service.go`
  - can already read a project source archive from object storage
  - can index file paths
  - can preview file content from the uploaded zip

This proves the repository already has a stable mechanism for reading source content from uploaded archives.

### Reporting

- `pkg/api/artifact/service.go`
  - synthesizes generation reports from run metadata and persisted context items

## Available Evidence Inputs

Practical evidence sources already available in the repository:

- graph insight summary
- top hot files
- top hot functions
- entry functions
- source file paths attached to graph hotspot items
- uploaded source archive for `zip_upload` projects

## Gaps

The current pipeline does not:

- retrieve source excerpts from the uploaded repository
- rank or bound repository excerpts as explicit evidence items
- distinguish between coarse metadata and concrete evidence coverage in reports
- show the provider a structured evidence bundle beyond graph summaries

## Upstream / Downstream Considerations

- Upstream:
  - graph insight snapshots must already exist or be buildable
  - source archive must exist in object storage
- Downstream:
  - current report and Studio views should continue working with additive response fields or richer markdown only

## Main Opportunity

Because source archive reading already exists, phase 1 can introduce evidence retrieval without adding a new storage system or agent framework. The smallest practical step is:

- choose a bounded set of relevant files from graph insights
- read their contents from the uploaded source archive
- extract short snippets
- persist them as evidence context items
- feed them into generation
