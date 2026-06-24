# Knowledge Generation Studio Tech Spec - Current State

## Backend conventions currently in use

### Router organization

- `pkg/api/router.go` wires services and handlers into `/api/v1`
- domains are grouped as:
  - `auth`
  - `project`
  - `job`
  - `upload`
  - `graph`
  - `files`
  - `observability`

### DTO and handler patterns

- each API domain typically has:
  - `dto.go`
  - `handler.go`
  - `service.go`
- handlers use:
  - Gin
  - `ShouldBindJSON`
  - `middleware.GetUserID`
  - domain-specific `ErrorResponse`

### Model and migration patterns

- models live in `internal/models`
- SQL migrations live in `scripts/migrations`
- current migrations are numbered in ascending order:
  - `001_create_users`
  - `002_create_projects`
  - `003_create_jobs`

### Frontend patterns

- all pages are under `web/app/src/app`
- dashboard routes live under `web/app/src/app/(dashboard)`
- API client types and functions are centralized in `web/app/src/lib/api.ts`
- the shared component layer is still intentionally small

## Missing implementation-level assets

There are currently no:

- generation tables
- artifact tables
- template tables
- generation API handlers
- template API handlers
- artifact API handlers
- frontend studio/templates/artifacts routes

## Implementation consequence

The implementation should be added as new domains rather than modifying the current graph/files pages into overloaded multi-purpose surfaces.
