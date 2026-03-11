# Knowledge Generation Execution + Artifact Phase 1 Requirements

## Background

The repository already supports:

- generation schema persistence
- template CRUD and versioning
- generation run create/list/detail APIs
- Studio run submission and status polling

The current gap is that generation runs remain stuck in `pending` because there is still no execution path and no artifact retrieval path. Users can submit a run, but they cannot receive any generated output.

This phase should add a truthful first execution slice without pretending a full LLM stack exists. The execution behavior must be explicit: it is a rule-based, snapshot-backed artifact builder built on top of already available project metadata, request config, and graph insight snapshots.

## Goals

- move generation runs from `pending` into terminal states
- persist generation context evidence used during execution
- persist at least one artifact for successful runs
- expose project-scoped artifact read APIs
- surface generated artifact output in the Studio page

## Non-Goals

- real LLM/provider/model integration
- multi-step tool calling or agent execution
- artifact publishing/export/download
- retry/regenerate/cancel APIs
- artifact feedback APIs
- dedicated artifact index/detail routes outside Studio

## Inputs

- existing `generation_runs` records created by Studio
- referenced template and template version
- referenced successful analysis job
- project metadata
- optional persisted graph insight snapshot for the source job version
- user-provided `request_config`

## Outputs

- updated generation run lifecycle fields:
  - `status`
  - `started_at`
  - `completed_at`
  - `error_message`
  - `context_plan`
- persisted `generation_context_items`
- persisted `generation_artifacts`
- artifact list/detail/content APIs
- Studio artifact preview for the latest successful run

## Scope

### Backend

- API-side background processor for pending generation runs
- deterministic execution/orchestration package
- artifact read APIs:
  - `GET /api/v1/projects/:id/artifacts`
  - `GET /api/v1/artifacts/:id`
  - `GET /api/v1/artifacts/:id/content`

### Frontend

- extend API client with artifact types and endpoints
- show latest artifact summary/content in Studio
- show recent artifact list in Studio

## Constraints

- no database migration in this phase unless strictly necessary
- must work with existing schema and currently deployed demo data
- execution must be auditable and reproducible from stored metadata
- must not label output as model-generated when it is deterministic
- keep artifact payloads inline in PostgreSQL for this phase

## Risks

- public API expansion adds compatibility surface
- background processor could race and execute the same run twice if claiming logic is weak
- snapshot availability may differ from selected source job version
- deterministic artifacts may be mistaken for final LLM-quality output if wording is vague

## Risk Controls

- claim runs inside a transaction using status transition guard
- record execution engine and deterministic metadata in artifact fields
- degrade gracefully when graph insight snapshot is unavailable
- make UI wording explicit that this phase is snapshot-backed execution

## Acceptance Criteria

1. A newly created generation run eventually leaves `pending` without manual SQL intervention.
2. A successful run stores at least one `generation_context_item`.
3. A successful run stores at least one `generation_artifact`.
4. Authenticated users can list project artifacts and fetch artifact detail/content.
5. Studio can display the latest generated artifact content for the project.
6. If execution fails, the run ends in `failed` with an error message.
