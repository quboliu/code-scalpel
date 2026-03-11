# Knowledge Generation Schema Phase 1 - Design

## Selected scope

Implement only the persistence/model foundation:

- SQL migrations `004-010`
- GORM models
- server AutoMigrate registration

## Design decisions

### 1. Keep SQL and GORM aligned

Each new table will have:

- explicit SQL migration
- matching GORM model
- stable `TableName()` method

### 2. Register all new models in server startup

Because the current server already uses AutoMigrate, new models must be added there to keep runtime behavior coherent.

### 3. Prefer JSONB for extensible fields

Use JSONB for:

- tags
- content_schema
- theme_config
- validation_rules
- request_config
- context_plan
- payload
- rendered_meta

This reduces early schema churn while preserving structured querying options later.

### 4. Keep v1 engines and kinds open as strings

Do not hardcode narrow Go enums yet for every field. Use string fields with clear comments and SQL defaults so later format expansion remains simple.

## Planned file changes

SQL:

- `scripts/migrations/004_create_template_categories.up.sql`
- `scripts/migrations/004_create_template_categories.down.sql`
- `scripts/migrations/005_create_templates.up.sql`
- `scripts/migrations/005_create_templates.down.sql`
- `scripts/migrations/006_create_template_versions.up.sql`
- `scripts/migrations/006_create_template_versions.down.sql`
- `scripts/migrations/007_create_generation_runs.up.sql`
- `scripts/migrations/007_create_generation_runs.down.sql`
- `scripts/migrations/008_create_generation_context_items.up.sql`
- `scripts/migrations/008_create_generation_context_items.down.sql`
- `scripts/migrations/009_create_generation_artifacts.up.sql`
- `scripts/migrations/009_create_generation_artifacts.down.sql`
- `scripts/migrations/010_create_generation_feedback.up.sql`
- `scripts/migrations/010_create_generation_feedback.down.sql`

Models:

- `internal/models/template_category.go`
- `internal/models/template.go`
- `internal/models/template_version.go`
- `internal/models/generation_run.go`
- `internal/models/generation_context_item.go`
- `internal/models/generation_artifact.go`
- `internal/models/generation_feedback.go`

Bootstrap:

- `cmd/server/main.go`

## Verification plan

- check migration filenames and numbering
- inspect SQL up/down pairing
- inspect model/table alignment
- verify new models are included in AutoMigrate call
