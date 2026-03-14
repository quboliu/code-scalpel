# Knowledge Generation Schema Phase 1 - Requirements

## Background

The technical specification for the knowledge generation studio is complete. The first implementation milestone is the persistence foundation.

## Goals

- Add the database schema needed for:
  - template categories
  - templates
  - template versions
  - generation runs
  - generation context items
  - generation artifacts
  - generation feedback
- Add corresponding GORM models under `internal/models`
- Ensure the running server includes the new models in startup migration behavior

## Non-goals

- No API handlers or services in this phase
- No frontend routes or pages in this phase
- No generation runtime/orchestrator in this phase

## Inputs

- approved technical spec under `docs/change/202603110323-knowledge-generation-studio-tech-spec/`
- current migration files in `scripts/migrations`
- current GORM model patterns in `internal/models`
- current server startup migration behavior in `cmd/server/main.go`

## Outputs

- migration files `004-010`
- new model files in `internal/models`
- startup migration registration for the new models

## Constraints

- Must preserve existing schema and application behavior
- Must fit current naming/style conventions
- Must not break current project/job functionality

## Risks

- SQL migration definitions and GORM tags can diverge if not kept aligned
- startup AutoMigrate may create drift if models are incomplete
- enum-like string fields need clear allowed values even if not yet enforced everywhere

## Acceptance criteria

- all planned tables have up/down migration files
- corresponding models exist with stable table names
- `cmd/server/main.go` includes new models in AutoMigrate
- schema names and field semantics align with the approved technical spec
