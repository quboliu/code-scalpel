# Knowledge Generation Schema Phase 1 - Current State

## Existing persistence

Current SQL migration set:

- `001_create_users`
- `002_create_projects`
- `003_create_jobs`

Current GORM models:

- `User`
- `Project`
- `Job`
- `GraphInsightSnapshot`

## Actual migration behavior

Although SQL migration files exist, the running API server also performs:

```go
db.AutoMigrate(&models.User{}, &models.Project{}, &models.Job{}, &models.GraphInsightSnapshot{})
```

This means adding only SQL files would be incomplete for the current runtime behavior. New models must also be registered in startup migration.

## Missing schema

There are no tables yet for:

- template categories
- templates
- template versions
- generation runs
- generation context items
- generation artifacts
- generation feedback

## Implication

This phase must deliver both:

- SQL migration files
- model definitions plus AutoMigrate registration
