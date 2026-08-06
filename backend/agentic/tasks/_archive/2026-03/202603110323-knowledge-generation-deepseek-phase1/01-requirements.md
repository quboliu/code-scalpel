# Knowledge Generation DeepSeek Phase 1 Requirements

## Background

The current generation pipeline is end-to-end functional, but execution is still powered by a deterministic rule-based renderer. That was the correct first step for unblocking the lifecycle, but it is no longer enough for the mainline goal of real generation output.

The immediate requirement is to integrate DeepSeek as the first real model provider and make the current generation pipeline prefer DeepSeek when credentials are available. The user has already placed a DeepSeek API key in the repository-local file `.api_key`.

## Goals

- add a provider abstraction to generation execution
- integrate DeepSeek Chat Completions as the first real provider
- make generation runs prefer DeepSeek when credentials are configured
- keep the deterministic renderer as a fallback when DeepSeek is unavailable
- ensure local docker deployment can pass the DeepSeek key without baking it into the image
- verify one real run produces a model-backed artifact through the existing Studio/run/artifact path

## Non-Goals

- multi-provider UI or provider switching in Studio
- DeepSeek tool calling
- DeepSeek reasoning mode (`deepseek-reasoner`)
- generation worker/queue refactor
- artifact export/publish/feedback

## Inputs

- existing generation run payloads
- existing template/template version metadata
- source analysis job metadata
- optional graph insight snapshot
- DeepSeek API key from environment or `.api_key`

## Outputs

- provider-aware generation execution path
- DeepSeek-backed artifact content when configured
- stored provider/model metadata on generation runs and artifacts
- deployment path that injects the API key at runtime rather than copying secret files into images

## Constraints

- current `generation_runs` and artifact schema should be reused
- current API and Studio flow should remain compatible
- DeepSeek integration must use official documented chat completion semantics
- secrets must not be committed into images or source files

## Risks

- external provider latency/failures can cause runs to fail
- provider output format may drift from expected markdown shape
- deployment config changes can accidentally expose or omit the API key
- prompt construction may produce overly large requests if context is not bounded

## Risk Controls

- bound prompt context and output token count
- keep deterministic fallback available when DeepSeek credentials are absent
- exclude `.api_key` from image build context
- pass provider secret through runtime environment
- record provider/model metadata for traceability

## Acceptance Criteria

1. A new generation run uses DeepSeek by default when credentials are configured.
2. The run stores provider/model metadata rather than leaving them blank.
3. A successful run persists a model-backed artifact with non-empty markdown content.
4. Local docker deployment can run without copying `.api_key` into the built image.
5. If DeepSeek is unavailable, the system either falls back deterministically when unconfigured or fails clearly when explicitly using DeepSeek.
