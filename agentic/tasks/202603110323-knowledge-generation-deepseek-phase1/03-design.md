# Knowledge Generation DeepSeek Phase 1 Design

## Candidate options

### Option A - Hardcode DeepSeek directly into the current orchestrator

Pros:

- smallest code diff

Cons:

- bakes provider logic into orchestration flow
- makes future provider expansion harder
- keeps fallback logic messy

### Option B - Introduce a minimal provider abstraction and plug DeepSeek into it

Pros:

- preserves current execution lifecycle while isolating provider logic
- supports fallback to deterministic rendering
- creates a clean seam for future providers and workerization

Cons:

- slightly larger refactor than a hardcoded client

## Chosen approach

Choose Option B.

Phase 1 will add a minimal provider abstraction with two execution modes:

- `deepseek`
- `rule-based`

Selection rules:

1. if the run explicitly requests `model_provider`, use that
2. otherwise use configured generation default provider
3. if the selected provider is `deepseek` and credentials exist, call DeepSeek
4. if provider selection resolves to `auto` and DeepSeek is unconfigured, use deterministic fallback
5. if the run explicitly resolves to `deepseek` but the provider cannot execute, fail clearly

## Configuration changes

Add generation/provider config to `internal/config/config.go`, including:

- default provider
- default model
- DeepSeek base URL
- DeepSeek API key
- DeepSeek API key file path
- DeepSeek timeout
- DeepSeek max tokens

Secret loading behavior:

- prefer `DEEPSEEK_API_KEY`
- fallback to reading `.api_key` or configured key file on host runtime
- parse either raw key content or `DEEPSEEK=...` / `DEEPSEEK_API_KEY=...`

## Backend changes

### `pkg/generation`

Add:

- provider interface
- DeepSeek client implementation
- prompt builder for model execution
- deterministic fallback renderer split from provider flow

Update orchestrator to:

- build bounded prompt context from template, run request, source job, and insight snapshot
- call DeepSeek when selected
- store returned content as artifact markdown
- store provider/model metadata in run and artifact rendered meta

### `pkg/api/generation/service.go`

Inject config-backed defaults so runs created from Studio inherit:

- `model_provider = deepseek` when configured
- `model_name = deepseek-chat` by default

## Prompt strategy

Use DeepSeek chat completion with:

- system prompt:
  - template system prompt
  - output language requirement
  - markdown-only output requirement
  - no hallucinated certainty beyond provided context
- user prompt:
  - project metadata
  - requested goal and scope
  - template instruction/body
  - bounded insight snapshot summary/hotspots

The output contract remains markdown.

## Deployment / secret handling

### `.dockerignore`

Add `.api_key` so secrets are not baked into images.

### `deployments/docker-compose.yml`

Pass through generation/provider env vars for `server`, including `DEEPSEEK_API_KEY`.

Deployment procedure for local verification:

1. export `DEEPSEEK_API_KEY` from `.api_key`
2. rebuild server/frontend
3. restart compose services

## Compatibility impact

- existing run and artifact APIs remain compatible
- Studio submission contract remains compatible
- server deployment gains new environment variables

## Rollback plan

1. revert provider abstraction and DeepSeek client
2. revert config/deploy additions
3. keep deterministic renderer as sole execution mode
4. rebuild and redeploy server/frontend

## Validation plan

- `go test -buildvcs=false ./...`
- `npm run build`
- rebuild and redeploy docker services with `DEEPSEEK_API_KEY` exported
- create a fresh generation run
- verify run stores `model_provider = deepseek` and `model_name = deepseek-chat`
- verify artifact content differs from deterministic boilerplate and is model-generated markdown
