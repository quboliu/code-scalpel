# Fix Compass 01

## Identity

- Date: 2026-03-09
- Scope: Platform CLI container build
- Symptom: `code-scalpel auth login` fell back to legacy offline analysis instead of running the platform auth command
- Severity: High
- Status: Fixed

## Field Signal

- Running `./bin/code-scalpel auth login --email demo@codescalpel.local --password 'Demo123456!'` executed offline analysis logic.
- The observed process attempted to analyze the current directory and failed with `go command required, not found`.

## Root Cause

- The CLI container build compiled `./cmd/cli/main.go` as a single file.
- Platform subcommands live in sibling files such as `cmd/cli/platform.go`, so they were excluded from that build product.

## Repair

- Changed the Docker build target from `./cmd/cli/main.go` to the full `./cmd/cli` package.
- This ensures all command handlers are linked into the final binary.

## Verification

- Source inspection confirmed `cmd/cli/main.go` routes `auth`, `projects`, `jobs`, and `config` to handlers implemented outside `main.go`.
- The build target now matches the package-level build used by `make build-cli`.

## Prevention

- Keep all Go CLI builds package-based unless there is a deliberate single-file program.
- Prefer one canonical build path across `Makefile`, local scripts, and Dockerfiles.
