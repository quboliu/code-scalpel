# CLI E2E Go Master Verification - Design

## Candidate approaches

### Option A - Browser UI walkthrough

Rejected because the user explicitly requested using current CLI capabilities.

### Option B - Raw curl/API walkthrough

Possible, but weaker than using the actual CLI surface the user asked to validate.

### Option C - CLI-first flow with direct status inspection

Selected.

## Selected approach

Use the platform CLI for the full operable path and only rely on shell parsing for extracting IDs and summarizing results.

## Planned flow

1. Confirm local Go toolchain / CLI execution path.
2. Log in with the existing admin account.
3. Create a dedicated verification project for the Go master archive.
4. Upload `/home/quboliu/Downloads/go-master.zip`.
5. Trigger analysis for language `go`.
6. Poll job status to terminal state or until a meaningful blocker appears.
7. Inspect:
   - project details
   - job list / job details
   - graph summary
   - file tree and one file content sample if available

## Why this approach

- exercises the public CLI surface
- validates the most important end-to-end business flow
- keeps evidence concrete and reproducible

## Interface / data changes

- none

## Rollback / cleanup

- if desired after verification, the created project can be deleted via CLI
- default plan is to keep the project unless cleanup is requested, to preserve evidence

## Verification plan

- capture key command outputs
- record created project ID and job ID
- record whether analysis reached success, failure, timeout, or another guard condition
- record graph/file inspection results
