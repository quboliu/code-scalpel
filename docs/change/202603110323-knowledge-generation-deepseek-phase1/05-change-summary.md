# Knowledge Generation DeepSeek Phase 1 Change Summary

## What changed

- added generation provider configuration and secret loading
- added DeepSeek client and provider abstraction under `pkg/generation`
- updated generation run creation to default `model_provider` / `model_name`
- updated orchestrator to choose between:
  - `deepseek`
  - `rule-based` fallback
- updated docker deployment to pass DeepSeek environment variables into `server`
- excluded `.api_key` from docker build context
- updated Studio wording to reflect DeepSeek-first execution and show provider/model metadata

## Why this change was made

The previous execution phase proved lifecycle correctness but still produced deterministic fallback output. This phase moves the mainline onto a real model provider while preserving the existing run/artifact flow and keeping the deterministic renderer as a fallback.

## Files changed

### Documentation

- `docs/change/202603110323-knowledge-generation-deepseek-phase1/01-requirements.md`
- `docs/change/202603110323-knowledge-generation-deepseek-phase1/02-current-state.md`
- `docs/change/202603110323-knowledge-generation-deepseek-phase1/03-design.md`
- `docs/change/202603110323-knowledge-generation-deepseek-phase1/04-verification.md`
- `docs/change/202603110323-knowledge-generation-deepseek-phase1/05-change-summary.md`
- `docs/change/202603110323-knowledge-generation-deepseek-phase1/06-closure.md`

### Backend config and API

- `.dockerignore`
- `deployments/docker-compose.yml`
- `internal/config/config.go`
- `pkg/api/generation/service.go`
- `pkg/api/generation/handler.go`
- `pkg/api/router.go`

### Generation runtime

- `pkg/generation/provider.go`
- `pkg/generation/deepseek.go`
- `pkg/generation/prompt.go`
- `pkg/generation/orchestrator.go`
- `pkg/generation/processor.go`
- `pkg/generation/renderer.go`

### Frontend

- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`

## Config / deployment changes

Added runtime configuration support for:

- `GENERATION_DEFAULT_PROVIDER`
- `GENERATION_DEFAULT_MODEL`
- `DEEPSEEK_BASE_URL`
- `DEEPSEEK_API_KEY`
- `DEEPSEEK_TIMEOUT`
- `DEEPSEEK_MAX_TOKENS`
- `DEEPSEEK_TEMPERATURE`

Also added file-based fallback loading from `.api_key` or `DEEPSEEK_API_KEY_FILE` for non-container runs.

## Risk assessment

- external provider dependency adds latency and failure surface
- deployment now depends on runtime secret injection
- prompt quality directly affects artifact quality

## Rollback plan

1. revert DeepSeek provider files and config loading
2. revert compose env pass-through and `.dockerignore` change if desired
3. keep deterministic renderer as the only execution mode
4. rebuild and redeploy server/frontend

## Monitoring recommendations

- track generation run duration after DeepSeek becomes default
- watch failed run counts and `error_message` patterns for provider/API failures
- watch request latency and backlog if many runs are created concurrently

## Known limitations

- only `deepseek-chat` path is integrated in this phase
- no streaming output
- no dedicated generation worker yet
- prompt engineering is still basic and template-body aware, not tool-driven retrieval
- Studio still relies on polling rather than push updates
