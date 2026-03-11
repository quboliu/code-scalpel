# Knowledge Generation Retrieval Evidence Phase 1 Change Summary

## What Changed

Added the first retrieval/evidence layer to the knowledge-generation pipeline.

Main changes:

- generation runtime now builds a bounded evidence bundle from graph hotspot files and the uploaded source archive
- retrieved source excerpts are persisted as `generation_context_items`
- DeepSeek prompts now include retrieved evidence excerpts
- deterministic fallback artifacts now render retrieved evidence when available
- generation reports now expose evidence coverage, snippet counts, and retrieved file provenance
- retrieval errors are surfaced into `context_plan` / `retrieval_bundle` instead of being silent
- docker compose now passes MinIO configuration into `generation-worker`

## Why

The current bottleneck was evidence quality. Previously the provider only saw project metadata plus graph summaries. This phase adds concrete source-code excerpts without introducing agent loops.

## Files Changed

- `pkg/generation/evidence.go`
- `pkg/generation/processor.go`
- `pkg/generation/orchestrator.go`
- `pkg/generation/prompt.go`
- `pkg/generation/renderer.go`
- `pkg/api/router.go`
- `cmd/worker/main.go`
- `pkg/api/artifact/dto.go`
- `pkg/api/artifact/service.go`
- `deployments/docker-compose.yml`

## Config / Interface / Data Changes

- public generation/artifact APIs remain backward compatible
- artifact report response gains additive `evidence_coverage`
- `generation_context_items` now include additive source types:
  - `retrieval_bundle`
  - `source_file_excerpt`
- deployment configuration changed:
  - `generation-worker` now receives MinIO connection environment variables and depends on `minio`

## Rollback Plan

1. revert the retrieval/evidence runtime changes
2. revert artifact report enhancements
3. revert the `generation-worker` MinIO environment additions in compose
4. rebuild and redeploy `server` and `generation-worker`

## Known Limits

- retrieval currently prioritizes hot files only; entry-function and hot-function evidence is limited by file-path availability
- snippet extraction uses bounded file-head excerpts, not semantic chunk selection
- retrieval is still system-owned and one-shot; there is no model-driven evidence expansion yet
