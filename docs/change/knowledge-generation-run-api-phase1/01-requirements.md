# Knowledge Generation Run API Phase 1 - Requirements

## Background

The project already has:

- schema support for `generation_runs`
- template CRUD and template version APIs
- browser-visible `/templates` and `/projects/:id/studio` pages

The current Studio page is intentionally blocked at configuration-and-preview only because there is still no backend API for creating or querying generation runs.

## Goal

Deliver the first generation-run backend slice so the platform can persist and query generation requests safely.

This phase must allow the server to:

- create a generation run for a project
- list generation runs for a project
- fetch generation run detail by run ID
- validate project, template, template version, and source analysis job relationships
- persist the selected source fingerprint into `generation_runs`

## Non-goals

This phase will not:

- execute LLM generation
- build a context planner
- create artifacts
- add artifact APIs
- add retry/regenerate/cancel endpoints
- enable the frontend submit button yet

## Inputs

### Create generation run request

- `project_id` from route
- authenticated user ID
- `mode`
- `target_kind`
- `template_id`
- `template_version_id`
- optional `source_job_id`
- optional `output_language`
- optional `model_provider`
- optional `model_name`
- optional `request_config`

## Outputs

### API outputs

- created generation run record
- generation run list for a project
- generation run detail

### Stored data

- validated `generation_runs` row with:
  - selected project
  - selected template and version
  - selected source analysis job
  - copied source fingerprint
  - initial status `pending`
  - request metadata JSON

## Scope

Impacted areas:

- new backend package `pkg/api/generation`
- main router registration
- verification docs for the new API slice

## Constraints

- must follow existing auth and ownership rules
- must not fake execution progress or artifacts
- must reuse the existing analysis-job/source-fingerprint model already used by `jobs.commit_hash`
- must keep the phase additive and not refactor unrelated API domains

## Risks

- a generation run can be created against a stale or missing analysis snapshot if source job validation is weak
- project/template visibility mismatches can leak data if access checks are inconsistent
- JSON payload fields can become malformed if validation is too loose
- the current system has no dedicated generation worker yet, so users may assume `pending` means execution exists when it does not

## Acceptance criteria

1. authenticated users can `POST /api/v1/projects/:id/generation/runs` and receive a persisted run when the project, template, template version, and source job are valid
2. the create API rejects invalid project/template/template-version/source-job combinations with clear status codes
3. authenticated users can `GET /api/v1/projects/:id/generation/runs`
4. authenticated users can `GET /api/v1/generation/runs/:id`
5. created runs persist `source_job_id` and `source_fingerprint`
6. initial status is explicitly `pending`
7. the backend builds successfully and API smoke verification passes
