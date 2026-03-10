# Fix Compass 05

## Identity

- Date: 2026-03-09
- Scope: Worker Go runtime
- Symptom: analysis job for `go-master.zip` failed with `go.mod requires go >= 1.27`
- Severity: High
- Status: Fixed

## Field Signal

- Job error:
  - `go.mod requires go >= 1.27 (running go 1.25.5; GOTOOLCHAIN=local)`
- Worker runtime confirmed:
  - `go version go1.25.5 linux/arm64`

## Root Cause

- The worker image was pinned to `golang:1.25.5-bookworm` for both build and runtime.
- The uploaded target archive uses a newer module toolchain floor than the worker provides.

## Repair

- Kept the existing worker base image, but explicitly set `GOTOOLCHAIN=auto` in the runtime image.
- Installed `gotip` in both the worker builder and runtime images and wired `go` to that wrapper.
- This keeps the compiled worker binary and the runtime `go` command on the same source-processing/toolchain generation.
- Kept the change scoped to worker infrastructure so API and CLI images remain untouched.

## Verification

- The worker runtime no longer inherits the restrictive `GOTOOLCHAIN=local` mode.
- A live container test completed `gotip download` successfully on `linux/arm64`.
- The worker build and runtime paths now use the same tip toolchain contract for source analysis.

## Prevention

- Treat worker language toolchains as product dependencies, not build-only details.
- Add compatibility checks between declared project language versions and worker runtime versions.
