# Knowledge Generation Template API Phase 1 - Current State

## Current implementation locations

- API routing is centralized in `pkg/api/router.go`
- Existing domains follow `dto.go`, `service.go`, and `handler.go`
- Authenticated user identity is extracted with `pkg/api/middleware.GetUserID`
- Knowledge-generation persistence objects already exist in:
  - `internal/models/template_category.go`
  - `internal/models/template.go`
  - `internal/models/template_version.go`
- Schema has already been deployed for:
  - `template_categories`
  - `templates`
  - `template_versions`

## Key code paths

- Request enters Gin router in `pkg/api/router.go`
- Domain handler validates request and resolves current user from middleware
- Domain service reads/writes through GORM models
- Responses are converted through DTO helpers inside the same domain package

## Known gaps

- There is no `pkg/api/template` package at all
- No template routes are registered
- No way to browse or mutate template data through HTTP
- No server-side rules yet for template visibility and ownership
- No template version consistency logic yet

## Modules and dependencies relevant to this change

- `pkg/api/router.go`
- `pkg/api/middleware/auth.go`
- `internal/models/template_category.go`
- `internal/models/template.go`
- `internal/models/template_version.go`
- PostgreSQL tables created in `scripts/migrations/004-006`

## Upstream and downstream impact

- Upstream: authenticated users and future frontend studio pages will call these APIs
- Downstream: future generation-run orchestration will depend on template and template-version selection
- Operationally: only the API server is affected in this phase

## Current limitations to preserve or work around

- There is no user role or admin flag in `users`
- Because of that, this phase cannot safely expose full system-template governance
- Current models store JSON-like fields as strings, so API validation must at least ensure non-empty body and sane default payloads

