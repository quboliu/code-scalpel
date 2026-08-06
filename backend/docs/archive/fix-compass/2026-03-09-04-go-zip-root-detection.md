# Fix Compass 04

## Identity

- Date: 2026-03-09
- Scope: Go worker source root detection
- Symptom: uploaded `go-master.zip` retried three times and failed during package loading
- Severity: High
- Status: Fixed

## Field Signal

- Worker log:
  - `pattern ./...: directory prefix . does not contain main module or its selected dependencies`
- The uploaded archive is a GitHub-style ZIP with one top-level wrapper directory.
- The Go source tree keeps its primary module at `src/go.mod`, not at the archive root.

## Root Cause

- `resolveGoRoot` only handled:
  - a root directory that already contains `go.mod`
  - a single immediate child directory with `go.mod`
- For `go-master.zip`, the extracted tree looked like:
  - `<extract>/go-master/...`
  - `<extract>/go-master/src/go.mod`
- The resolver stopped too early and analyzed the wrong directory.

## Repair

- Added iterative root normalization for archives that wrap the repository in a single top-level directory.
- Added a Go source tree special-case that prefers `src/` when `src/go.mod` exists.
- Kept the previous fallback behavior for normal module repositories.

## Verification

- The resolver now maps:
  - ZIP wrapper root -> repository root
  - Go source tree root -> `src/`
- This matches the on-disk structure of `/home/quboliu/Downloads/go-master.zip`.

## Prevention

- Treat downloaded source archives as potentially different from cloned repository layouts.
- Root detection should normalize archive wrappers before assuming analysis entrypoints.
