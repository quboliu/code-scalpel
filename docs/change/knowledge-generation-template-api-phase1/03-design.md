# Knowledge Generation Template API Phase 1 - Design

## Candidate options

### Option A: implement full template center backend in one phase

- Pros:
  - one-shot completion for templates, categories, and governance
- Cons:
  - too much scope for one slice
  - blocked by missing user-role model
  - higher regression risk

### Option B: implement minimal template APIs first

- Pros:
  - smallest deployable slice
  - enough for frontend template center and studio selection
  - avoids inventing an incomplete admin system
- Cons:
  - category management remains read-only for now
  - system-template governance is deferred

## Selected approach

Choose Option B.

This phase will implement:

- read-only category listing
- template create/list/get/update
- template version create/list/get

This phase will explicitly defer:

- template deletion
- category mutation
- publishing workflows
- role-based system-template governance

## API design

### `GET /api/v1/template-categories`

Query params:

- `kind` optional, `document|diagram`

Behavior:

- auth required
- returns all categories ordered by `kind`, `sort_order`, `name`

### `GET /api/v1/templates`

Query params:

- `kind` optional
- `engine` optional
- `category_id` optional
- `status` optional
- `page` optional, default `1`
- `page_size` optional, default `20`, max `100`

Visibility rules:

- return templates where:
  - `visibility = 'system'`, or
  - `visibility = 'public'`, or
  - `owner_id = current_user`

### `POST /api/v1/templates`

Rules:

- auth required
- `owner_id` always set to current user
- allowed visibilities in this phase:
  - `private`
  - `public`
- reject `system` on create because the system has no admin-role model yet

### `GET /api/v1/templates/:id`

Behavior:

- auth required
- visible if system-visible, public, or user-owned
- preload category
- include:
  - metadata
  - latest version summary if present
  - default version summary if present

### `PUT /api/v1/templates/:id`

Rules:

- auth required
- only owner can update
- mutable fields:
  - `category_id`
  - `name`
  - `summary`
  - `tags`
  - `status`
  - `visibility`

Immutable fields in this phase:

- `kind`
- `engine`
- `slug`
- `owner_id`

### `GET /api/v1/templates/:id/versions`

Behavior:

- auth required
- visible if template visible
- ordered by `version_no desc`

### `POST /api/v1/templates/:id/versions`

Rules:

- auth required
- only owner can create versions
- `version_no` auto-increments from current max
- if `is_default = true`, clear previous default on the same template
- always update `templates.latest_version_no`

### `GET /api/v1/templates/:id/versions/:versionId`

Rules:

- auth required
- visible if template visible
- returned version must belong to the template in path

## Data handling rules

- `tags`, `content_schema`, `theme_config`, and `validation_rules` remain string-backed JSON payloads in this phase
- request DTOs accept these values as `json.RawMessage`-compatible strings or simple Go slices/maps rendered by the handler
- if omitted:
  - `tags` defaults to `[]`
  - `content_schema`, `theme_config`, `validation_rules` default to `{}`
- `template_body` must be non-empty

## Files to change

- add `pkg/api/template/dto.go`
- add `pkg/api/template/service.go`
- add `pkg/api/template/handler.go`
- update `pkg/api/router.go`

## Compatibility impact

- additive backend change only
- no existing route changes
- no schema changes in this phase

## Rollback plan

- remove template route registration from `pkg/api/router.go`
- remove `pkg/api/template`
- redeploy server

Database rollback is not required because this phase reuses already deployed schema.

## Verification plan

- compile `./cmd/server`
- rebuild and redeploy `server`
- authenticate with the existing admin user
- verify category listing endpoint
- create a template
- retrieve and update the template
- create at least one template version
- list and fetch versions
