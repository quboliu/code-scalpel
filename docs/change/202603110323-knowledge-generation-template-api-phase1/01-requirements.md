# Knowledge Generation Template API Phase 1 - Requirements

## Background

The knowledge generation studio already has its schema foundation in place. The next smallest shippable slice is template management on the backend so the frontend can browse, create, and evolve reusable document and diagram templates.

## Goals

- Add authenticated backend APIs for template management
- Support listing template categories for browsing/filtering
- Support creating, listing, retrieving, and updating templates
- Support creating, listing, and retrieving template versions
- Keep the API shape aligned with the approved studio technical specification

## Non-goals

- No generation run orchestration in this phase
- No artifact APIs in this phase
- No template deletion in this phase
- No category create/update/delete in this phase
- No role-based admin/system-template workflow in this phase

## Inputs

- schema and models added in `202603110323-knowledge-generation-schema-phase1`
- approved contracts in `docs/change/202603110323-knowledge-generation-studio-tech-spec/03-design.md`
- current Gin API layering in `pkg/api/*`

## Outputs

- new `pkg/api/template` package with DTOs, service, and handler
- router registration for template routes
- deployable server build exposing template APIs under `/api/v1`

## Constraints

- Must preserve all existing project/job/upload/graph/file behaviors
- Must follow current authenticated API conventions in `pkg/api`
- Must avoid introducing an incomplete permission model
- Must remain deployable with the current docker-compose stack

## Risks

- System/private/public visibility semantics are not fully supported without roles
- JSON-like fields such as `tags`, `content_schema`, and `theme_config` can become inconsistent if validation is too loose
- Version creation must keep `latest_version_no` and `is_default` consistent

## Acceptance criteria

- `GET /api/v1/template-categories` works with auth and optional `kind` filtering
- `GET /api/v1/templates` returns templates visible to the current user
- `POST /api/v1/templates` creates a template owned by the current user
- `GET /api/v1/templates/:id` returns template metadata plus default/latest version summary
- `PUT /api/v1/templates/:id` updates a user-owned template
- `GET /api/v1/templates/:id/versions` lists versions for a visible template
- `POST /api/v1/templates/:id/versions` creates a new version and keeps default/latest metadata correct
- `GET /api/v1/templates/:id/versions/:versionId` returns a specific template version

