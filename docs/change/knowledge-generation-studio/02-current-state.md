# Knowledge Generation Studio - Current State

## Existing reusable platform capabilities

### Project and source lifecycle

- `projects` and `uploads` already provide a project-scoped source lifecycle
- uploaded ZIP archives are stored in object storage under `projects/<project-id>/source.zip`
- the job system already persists project-scoped processing history and source fingerprint metadata in `jobs.commit_hash`

Relevant locations:

- `internal/models/project.go`
- `internal/models/job.go`
- `scripts/migrations/002_create_projects.up.sql`
- `scripts/migrations/003_create_jobs.up.sql`
- `pkg/api/job/service.go`
- `pkg/storage/s3/client.go`

### Source retrieval

- file tree and file content retrieval already exist for ZIP-based projects
- content retrieval includes:
  - encoding
  - line count
  - binary detection
  - truncation handling

Relevant locations:

- `pkg/api/files/service.go`
- `pkg/api/files/dto.go`
- `web/app/src/app/(dashboard)/projects/[id]/files/page.tsx`

### Graph retrieval

- graph snapshot retrieval already exists
- graph insights and drilldown endpoints already exist
- graph results are cached and versioned off the latest successful analysis

Relevant locations:

- `pkg/api/graph/service.go`
- `pkg/api/graph/handler.go`
- `web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx`

### Task execution model

- the system already has a queue-backed worker execution model for analysis jobs
- this is a strong precedent for future generation jobs

Relevant locations:

- `pkg/queue/postgres_queue.go`
- `pkg/worker/worker.go`
- `pkg/api/job/*`

### Frontend shell

- the dashboard already has:
  - project list
  - project overview
  - upload page
  - graph page
  - files page
  - observability page
- there is no generation-oriented page, artifact center, or template center today

Relevant locations:

- `web/app/src/app/(dashboard)/layout.tsx`
- `web/app/src/app/(dashboard)/projects/*`
- `web/app/src/app/(dashboard)/observability/page.tsx`

## Missing capabilities

The current system has no first-class support for:

- generation templates
- template versions
- generation runs
- generated artifacts
- model/tool orchestration
- context planning and bounded retrieval
- evidence/provenance capture for generated outputs
- diagram template management
- result preview / revision / publish workflow

## Architectural gaps

### No generation domain

There is no backend package for:

- `generation`
- `templates`
- `artifacts`
- `retrieval`
- `llm/tool execution`

### No persistence model

Current DB schema ends at users / projects / jobs. There is no storage model for:

- template metadata
- generation requests
- generation output versions
- prompt configurations
- generation provenance

### No retrieval orchestration

Although graph and file APIs exist, there is no layer that:

- plans context
- mixes graph and file evidence
- budgets prompt context
- supports tool calls during generation

### No page model for content production

The frontend is currently optimized for browsing and operations, not authoring or generation workflows.

## Design implications

The feature should not be treated as a small extension of the existing graph page. It needs a dedicated bounded generation architecture with:

- its own domain model
- its own persistence model
- its own job/artifact workflow
- its own studio-grade UI
