# Knowledge Generation Schema Phase 1 - Change Summary

## What changed

- Added SQL migrations for template, generation run, artifact, and feedback persistence
- Added corresponding GORM models
- Updated server startup AutoMigrate registration to include the new models

## Why

- The knowledge generation studio needs a persistence foundation before any API or frontend work can begin
- The current server relies on AutoMigrate in addition to SQL migration files, so models had to be registered at startup

## Files changed

- `cmd/server/main.go`
- `internal/models/template_category.go`
- `internal/models/template.go`
- `internal/models/template_version.go`
- `internal/models/generation_run.go`
- `internal/models/generation_context_item.go`
- `internal/models/generation_artifact.go`
- `internal/models/generation_feedback.go`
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

## Config / API / data impact

- No API routes added yet
- No frontend routes added yet
- Database schema foundation added for the knowledge generation domain

## Known limitations

- JSONB-oriented fields are modeled as Go strings for now; that is sufficient for this phase but later service-layer code may benefit from stronger typed wrappers
- No API or frontend functionality exists yet for these tables
