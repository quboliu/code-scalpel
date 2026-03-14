# Knowledge Generation Retrieval Evidence Phase 1 Design

## Candidate Options

### Option A - Only expand graph summary payloads

Pros:

- smallest change
- no new archive access during generation

Cons:

- still no concrete code evidence
- limited artifact-quality improvement

### Option B - Add bounded source-excerpt retrieval from uploaded zip archives

Pros:

- materially improves evidence quality
- uses existing archive storage path
- remains deterministic and bounded
- preserves current single-completion runtime

Cons:

- introduces archive I/O during generation
- requires path matching between insights and zip entries

### Option C - Build a generalized retrieval framework with many evidence types immediately

Pros:

- future-looking abstraction

Cons:

- too much design surface for the first retrieval phase
- high risk of architecture before proven value

## Chosen Approach

Choose Option B.

Phase 1 will add a bounded evidence builder that:

1. starts from graph insight signals
2. selects a small set of relevant file paths
3. reads those files from the uploaded source archive
4. extracts short source excerpts
5. persists them as new context items
6. injects them into prompts and reports

## Retrieval Strategy

### Evidence candidates

Primary candidates:

- top hot files from the graph insight snapshot
- files referenced by entry functions
- files referenced by hot functions

### Selection limits

To keep the prompt bounded:

- select at most 4 unique files
- extract at most 2 snippets per file
- cap each snippet by line count and character count
- cap total evidence items to a small fixed maximum

### Snippet extraction

For phase 1, use deterministic head excerpts:

- first non-empty region of the file
- bounded by max lines / chars

This is intentionally simple. Better semantic chunking can come later.

## Data Model

No schema change is required.

Persist new evidence as additive `generation_context_items` with source types such as:

- `source_file_excerpt`
- `retrieval_bundle`

Use:

- `source_key` for file path or bundle identifier
- `title` for a user-readable description
- `score` for relative ranking when available
- `payload` for snippet content and retrieval metadata

## Runtime Changes

### `pkg/generation`

Add bounded evidence retrieval helpers that:

- open the project source archive from object storage
- map graph insight file paths to zip paths
- read file content
- build source excerpt evidence

Update orchestrator to:

- build evidence bundle before prompt generation
- append evidence context items
- pass evidence bundle into prompt construction
- include retrieval coverage in context plan / artifact meta

Update deterministic renderer to:

- show retrieved evidence in the fallback artifact

Update prompt builder to:

- include a bounded evidence section in the provider prompt

### `pkg/api/artifact/service.go`

Enhance generation report synthesis to:

- recognize retrieval evidence context items
- report evidence coverage
- list retrieved files/snippet counts

## Compatibility Impact

- run/artifact APIs stay compatible
- context item set grows additively
- report output becomes richer without removing old fields

## Rollback Plan

1. revert retrieval helpers and orchestrator wiring
2. revert report enhancements
3. rebuild server/worker/frontend if needed

## Validation Plan

- `go test -buildvcs=false ./...`
- `npm --prefix web/app run build`
- create a fresh run against the default `go-master.zip` project
- confirm new evidence context items are persisted
- confirm report includes evidence coverage
- confirm successful runs still complete when evidence extraction yields zero snippets
