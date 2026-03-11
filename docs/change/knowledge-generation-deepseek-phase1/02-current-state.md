# Knowledge Generation DeepSeek Phase 1 Current State

## Current implementation position

### Generation execution

- `pkg/generation/processor.go`
- `pkg/generation/orchestrator.go`
- `pkg/generation/renderer.go`

The current execution path:

1. background processor claims a pending run
2. orchestrator loads project/template/source job
3. context items are persisted
4. a deterministic markdown renderer generates content
5. artifact is saved

This path does not call any external model provider.

### Run metadata

- `internal/models/generation_run.go`
- `pkg/api/generation/service.go`

The schema already has `model_provider` and `model_name`, but the current create path only fills them if the caller explicitly sends values. Studio does not send those fields, so they usually remain blank.

### Studio / frontend

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`

Studio currently reflects the phase-1 deterministic execution wording, which will become inaccurate once DeepSeek is live.

### Deployment / secrets

- `.dockerignore` does not currently exclude `.api_key`
- `deployments/docker-compose.yml` does not pass any DeepSeek-related environment variables into `server`

This means the current setup is unsafe for secret handling if the file is present in the repository root during image builds.

## Gaps

- no provider abstraction
- no DeepSeek client
- no generation-specific config section for provider defaults or secret loading
- no prompt builder for external-model execution
- no runtime injection path for DeepSeek credentials in docker deployment

## Relevant upstream/downstream modules

### Upstream

- config loading in `internal/config/config.go`
- API router/server startup in `pkg/api/router.go` and `cmd/server/main.go`

### Downstream

- artifact metadata exposed through `pkg/api/artifact`
- Studio artifact preview text and phase wording

## Constraints observed in the codebase

- the current generation processor runs in the API process, so provider calls happen on the server path after the run has been claimed
- docker image builds currently copy the entire repository context unless excluded
- current artifact/UI contracts are markdown-friendly, so `deepseek-chat` non-streaming markdown output is the smallest compatible DeepSeek integration
