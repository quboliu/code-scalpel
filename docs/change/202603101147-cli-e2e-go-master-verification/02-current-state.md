# CLI E2E Go Master Verification - Current State

## Provided artifact

- `/home/quboliu/Downloads/go-master.zip` exists and is approximately 39 MB.

## Available CLI capabilities

From `cmd/cli/main.go` and `cmd/cli/platform.go`, the CLI currently supports:

- `auth login`
- `auth me`
- `projects list`
- `projects create`
- `projects get`
- `projects upload`
- `projects analyze`
- `projects jobs`
- `projects graph`
- `projects files tree`
- `projects files content`
- `jobs get`

## Relevant execution path

The practical CLI path for this verification is:

1. authenticate via `auth login`
2. create a project via `projects create`
3. upload ZIP via `projects upload`
4. trigger analysis via `projects analyze`
5. inspect status via `projects jobs` and `jobs get`
6. inspect outputs via `projects graph` and/or `projects files ...`

## Environment assumptions

- frontend and server were already rebuilt and reported healthy in the previous task
- API is expected to be reachable at the default local base URL or an explicitly provided one

## Known behavioral constraints

- `projects analyze` requires a language flag
- `projects analyze --wait` polls until terminal status
- upload flow uses presigned URL + confirmation internally
- unchanged-source logic can return conflict if the same source is re-analyzed on the same project

## Potential blockers

- local CLI binary may need to be run through `go run ./cmd/cli` if no installed binary is present
- analysis duration for the Go repository may exceed a short verification window
- worker/runtime issues may surface only after job dispatch
