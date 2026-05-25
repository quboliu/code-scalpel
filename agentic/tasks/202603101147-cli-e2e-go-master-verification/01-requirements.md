# CLI E2E Go Master Verification - Requirements

## Background

The user requested an end-to-end verification of the currently exposed platform CLI capabilities using the local archive `~/Downloads/go-master.zip`.

## Goal

- Use the existing CLI/API capabilities to execute a real project flow end to end.
- Verify the platform can handle login, project creation, ZIP upload, analysis trigger, and result inspection for the provided archive.

## Non-goals

- No code changes unless the flow is blocked by a defect and a follow-up fix is explicitly requested.
- No UI-driven manual verification in a browser.
- No production data migration or environment reconfiguration.

## Inputs

- ZIP archive: `/home/quboliu/Downloads/go-master.zip`
- Running local services exposed by the current docker compose environment
- Existing CLI commands under `cmd/cli`

## Expected outputs

- Verified executable flow or a documented blocker
- Concrete IDs and results for:
  - authenticated session
  - created project
  - uploaded source archive
  - analysis job
  - graph/files inspection

## Constraints

- Must use current available CLI/platform capabilities as much as practical.
- Must work against the current local environment.
- Must preserve user data and avoid destructive actions unrelated to this verification.

## Risks

- The provided archive is large and may make analysis take significant time.
- Existing unchanged-source or active-job guards may alter behavior and need explicit interpretation.
- CLI coverage may not expose every UI behavior, requiring direct API-backed CLI flows only.

## Acceptance criteria

- Archive existence is verified.
- Session authentication succeeds.
- A project is created successfully.
- ZIP upload succeeds.
- Analysis is triggered successfully.
- Result state is inspected via CLI for jobs and at least one of graph/files endpoints.
- All evidence and blockers are documented.
