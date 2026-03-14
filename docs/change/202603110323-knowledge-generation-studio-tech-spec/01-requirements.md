# Knowledge Generation Studio Tech Spec - Requirements

## Background

The product-level architecture for the knowledge generation capability has been approved. The next step is to produce an implementation-ready technical specification that developers can execute directly.

## Goals

- Define concrete database migration scope and table layout.
- Define API routes, request DTOs, and response DTOs.
- Define backend package skeleton and implementation responsibilities.
- Define frontend routes, page structure, and component decomposition.
- Keep the design aligned with the current repository structure and coding patterns.

## Non-goals

- Writing production code in this phase.
- Finalizing vendor-specific LLM provider implementation details.
- Designing every single internal helper function or SQL query.

## Inputs

- approved architecture docs under `docs/change/202603110323-knowledge-generation-studio/`
- current API router structure
- current PostgreSQL migration style
- current frontend route layout

## Outputs

- implementation-ready technical specification
- migration plan
- backend module breakdown
- API surface contract draft
- frontend route/page/component spec

## Constraints

- Must fit the current migration sequence style under `scripts/migrations`
- Must fit current `pkg/api/<domain>` pattern
- Must preserve current project, graph, files, and analysis job semantics
- Must avoid collapsing generation runs into existing analysis jobs

## Risks

- overdesigning provider details too early
- under-specifying DTOs and route semantics
- creating a schema that makes provenance or iteration hard later

## Acceptance criteria

- concrete migration file plan exists
- core table definitions are explicit
- API route list is explicit
- DTO list is explicit
- backend package list is explicit
- frontend route and component list is explicit
- sequence of implementation milestones is explicit
