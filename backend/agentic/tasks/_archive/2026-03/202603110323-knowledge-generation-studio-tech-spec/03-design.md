# Knowledge Generation Studio Tech Spec - Design

## 1. Database migration plan

Recommended next migration files:

1. `004_create_template_categories.up.sql`
2. `004_create_template_categories.down.sql`
3. `005_create_templates.up.sql`
4. `005_create_templates.down.sql`
5. `006_create_template_versions.up.sql`
6. `006_create_template_versions.down.sql`
7. `007_create_generation_runs.up.sql`
8. `007_create_generation_runs.down.sql`
9. `008_create_generation_context_items.up.sql`
10. `008_create_generation_context_items.down.sql`
11. `009_create_generation_artifacts.up.sql`
12. `009_create_generation_artifacts.down.sql`
13. `010_create_generation_feedback.up.sql`
14. `010_create_generation_feedback.down.sql`

If you want fewer files, `004-010` can be compacted, but separate migrations are better for review and rollback.

## 1.1 Table definitions

### `template_categories`

Purpose:

- classify templates into navigable groups

Suggested SQL shape:

```sql
CREATE TABLE IF NOT EXISTS template_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind VARCHAR(32) NOT NULL,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    parent_id UUID REFERENCES template_categories(id) ON DELETE SET NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_template_categories_kind ON template_categories(kind);
CREATE INDEX IF NOT EXISTS idx_template_categories_parent_id ON template_categories(parent_id);
```

Allowed `kind`:

- `document`
- `diagram`

### `templates`

Purpose:

- stable template identity and browsing metadata

Suggested SQL shape:

```sql
CREATE TABLE IF NOT EXISTS templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind VARCHAR(32) NOT NULL,
    engine VARCHAR(32) NOT NULL,
    category_id UUID REFERENCES template_categories(id) ON DELETE SET NULL,
    owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    summary TEXT,
    tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'draft',
    visibility VARCHAR(32) NOT NULL DEFAULT 'system',
    latest_version_no INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_templates_kind ON templates(kind);
CREATE INDEX IF NOT EXISTS idx_templates_engine ON templates(engine);
CREATE INDEX IF NOT EXISTS idx_templates_category_id ON templates(category_id);
CREATE INDEX IF NOT EXISTS idx_templates_status ON templates(status);
CREATE INDEX IF NOT EXISTS idx_templates_visibility ON templates(visibility);
```

Allowed `engine` initially:

- `markdown`
- `mermaid`

Future:

- `graphviz`
- `d2`
- `excalidraw`
- `drawio`

### `template_versions`

Purpose:

- immutable revision records for template behavior and structure

Suggested SQL shape:

```sql
CREATE TABLE IF NOT EXISTS template_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_id UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
    version_no INTEGER NOT NULL,
    title VARCHAR(255),
    system_prompt TEXT NOT NULL DEFAULT '',
    instruction_prompt TEXT NOT NULL DEFAULT '',
    content_schema JSONB NOT NULL DEFAULT '{}'::jsonb,
    template_body TEXT NOT NULL,
    theme_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    validation_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(template_id, version_no)
);

CREATE INDEX IF NOT EXISTS idx_template_versions_template_id ON template_versions(template_id);
CREATE INDEX IF NOT EXISTS idx_template_versions_default ON template_versions(template_id, is_default);
```

### `generation_runs`

Purpose:

- top-level generation request and run lifecycle

Suggested SQL shape:

```sql
CREATE TABLE IF NOT EXISTS generation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    requested_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mode VARCHAR(32) NOT NULL,
    target_kind VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    template_id UUID NOT NULL REFERENCES templates(id) ON DELETE RESTRICT,
    template_version_id UUID NOT NULL REFERENCES template_versions(id) ON DELETE RESTRICT,
    source_job_id UUID REFERENCES jobs(id) ON DELETE SET NULL,
    source_fingerprint VARCHAR(128) NOT NULL,
    model_provider VARCHAR(64),
    model_name VARCHAR(128),
    output_language VARCHAR(16) NOT NULL DEFAULT 'zh',
    request_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    context_plan JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_message TEXT,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_generation_runs_project_id ON generation_runs(project_id);
CREATE INDEX IF NOT EXISTS idx_generation_runs_requested_by ON generation_runs(requested_by);
CREATE INDEX IF NOT EXISTS idx_generation_runs_status ON generation_runs(status);
CREATE INDEX IF NOT EXISTS idx_generation_runs_source_job_id ON generation_runs(source_job_id);
CREATE INDEX IF NOT EXISTS idx_generation_runs_created_at ON generation_runs(created_at);
```

Allowed `status`:

- `pending`
- `planning`
- `running`
- `validating`
- `success`
- `failed`
- `cancelled`

### `generation_context_items`

Purpose:

- provenance and evidence traceability

Suggested SQL shape:

```sql
CREATE TABLE IF NOT EXISTS generation_context_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    generation_run_id UUID NOT NULL REFERENCES generation_runs(id) ON DELETE CASCADE,
    source_type VARCHAR(32) NOT NULL,
    source_key TEXT NOT NULL,
    title TEXT,
    score NUMERIC(10,4),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    order_no INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_generation_context_items_run_id ON generation_context_items(generation_run_id);
CREATE INDEX IF NOT EXISTS idx_generation_context_items_source_type ON generation_context_items(source_type);
```

### `generation_artifacts`

Purpose:

- stored generation outputs and revisions

Suggested SQL shape:

```sql
CREATE TABLE IF NOT EXISTS generation_artifacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    generation_run_id UUID NOT NULL REFERENCES generation_runs(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    artifact_type VARCHAR(32) NOT NULL,
    engine VARCHAR(32) NOT NULL,
    title VARCHAR(255) NOT NULL,
    summary TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'draft',
    object_key TEXT,
    inline_content TEXT,
    rendered_meta JSONB NOT NULL DEFAULT '{}'::jsonb,
    preview_text TEXT,
    version_no INTEGER NOT NULL DEFAULT 1,
    parent_artifact_id UUID REFERENCES generation_artifacts(id) ON DELETE SET NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_generation_artifacts_run_id ON generation_artifacts(generation_run_id);
CREATE INDEX IF NOT EXISTS idx_generation_artifacts_project_id ON generation_artifacts(project_id);
CREATE INDEX IF NOT EXISTS idx_generation_artifacts_engine ON generation_artifacts(engine);
CREATE INDEX IF NOT EXISTS idx_generation_artifacts_parent_id ON generation_artifacts(parent_artifact_id);
```

### `generation_feedback`

Purpose:

- quality evaluation loop

Suggested SQL shape:

```sql
CREATE TABLE IF NOT EXISTS generation_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    generation_run_id UUID NOT NULL REFERENCES generation_runs(id) ON DELETE CASCADE,
    artifact_id UUID NOT NULL REFERENCES generation_artifacts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating INTEGER CHECK (rating BETWEEN 1 AND 5),
    feedback_type VARCHAR(32) NOT NULL,
    comment TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_generation_feedback_run_id ON generation_feedback(generation_run_id);
CREATE INDEX IF NOT EXISTS idx_generation_feedback_artifact_id ON generation_feedback(artifact_id);
```

## 2. Backend implementation layout

Recommended new files and packages:

### `internal/models`

- `template_category.go`
- `template.go`
- `template_version.go`
- `generation_run.go`
- `generation_context_item.go`
- `generation_artifact.go`
- `generation_feedback.go`

### `pkg/api/template`

- `dto.go`
- `handler.go`
- `service.go`

### `pkg/api/generation`

- `dto.go`
- `handler.go`
- `service.go`

### `pkg/api/artifact`

- `dto.go`
- `handler.go`
- `service.go`

### `pkg/generation`

- `orchestrator.go`
- `planner.go`
- `runner.go`

### `pkg/generation/context`

- `assembler.go`
- `budget.go`
- `selectors.go`

### `pkg/generation/tools`

- `registry.go`
- `project_tools.go`
- `graph_tools.go`
- `file_tools.go`
- `template_tools.go`

### `pkg/generation/templates`

- `resolver.go`
- `renderer.go`
- `validator.go`

### `pkg/generation/validators`

- `markdown.go`
- `mermaid.go`

### `pkg/llm`

- `client.go`
- `messages.go`
- `tools.go`
- `providers/` later if needed

### `pkg/retrieval`

- `graph_retriever.go`
- `file_retriever.go`
- `hybrid_retriever.go`

## 3. Backend domain contracts

## 3.1 Template API DTOs

### Create template request

```json
{
  "kind": "document",
  "engine": "markdown",
  "category_id": "uuid",
  "name": "Module Deep Dive",
  "slug": "module-deep-dive",
  "summary": "Generate a deep technical explanation for one module",
  "tags": ["module", "architecture"],
  "visibility": "system"
}
```

### Create template version request

```json
{
  "title": "v1 baseline",
  "system_prompt": "...",
  "instruction_prompt": "...",
  "content_schema": {
    "sections": [
      {"key": "summary", "title": "Summary", "required": true}
    ]
  },
  "template_body": "# {{project.name}}\\n\\n## Summary\\n...",
  "theme_config": {
    "palette": "sand-slate",
    "diagram": {
      "primary": "#9d6328"
    }
  },
  "validation_rules": {
    "required_headings": ["Summary", "Key Modules"]
  },
  "is_default": true
}
```

### Template response

```json
{
  "id": "uuid",
  "kind": "document",
  "engine": "markdown",
  "category_id": "uuid",
  "name": "Module Deep Dive",
  "slug": "module-deep-dive",
  "summary": "Generate a deep technical explanation for one module",
  "tags": ["module", "architecture"],
  "status": "active",
  "visibility": "system",
  "latest_version_no": 3,
  "created_at": "2026-03-10T00:00:00Z",
  "updated_at": "2026-03-10T00:00:00Z"
}
```

## 3.2 Generation API DTOs

### Create generation run request

```json
{
  "mode": "document",
  "target_kind": "module_deep_dive",
  "template_id": "uuid",
  "template_version_id": "uuid",
  "output_language": "zh",
  "request_config": {
    "tone": "professional",
    "depth": "deep",
    "audience": "engineering",
    "scope": {
      "packages": ["runtime"],
      "files": ["src/runtime/runtime2.go"],
      "graph_nodes": []
    }
  }
}
```

### Generation run response

```json
{
  "id": "uuid",
  "project_id": "uuid",
  "mode": "document",
  "target_kind": "module_deep_dive",
  "status": "running",
  "template_id": "uuid",
  "template_version_id": "uuid",
  "source_job_id": "uuid",
  "source_fingerprint": "etag:size",
  "output_language": "zh",
  "request_config": {},
  "context_plan": {},
  "error_message": "",
  "started_at": "2026-03-10T00:00:00Z",
  "completed_at": null,
  "created_at": "2026-03-10T00:00:00Z",
  "updated_at": "2026-03-10T00:00:00Z"
}
```

### Generation run detail response

Should additionally embed:

- `context_items`
- `artifacts`
- `template_summary`
- `source_job_summary`

## 3.3 Artifact API DTOs

### Artifact response

```json
{
  "id": "uuid",
  "generation_run_id": "uuid",
  "project_id": "uuid",
  "artifact_type": "document",
  "engine": "markdown",
  "title": "Go Runtime Module Deep Dive",
  "summary": "Generated technical explanation of runtime internals",
  "status": "draft",
  "preview_text": "This document explains...",
  "version_no": 1,
  "parent_artifact_id": null,
  "created_at": "2026-03-10T00:00:00Z",
  "updated_at": "2026-03-10T00:00:00Z"
}
```

### Artifact content response

```json
{
  "artifact_id": "uuid",
  "engine": "markdown",
  "content": "# Title\\n...",
  "rendered_meta": {
    "validated": true
  }
}
```

## 4. API route plan

Add to `pkg/api/router.go`:

- instantiate `templateService`
- instantiate `generationService`
- instantiate `artifactService`
- register:
  - `templateHandler.RegisterRoutes(...)`
  - `generationHandler.RegisterRoutes(...)`
  - `artifactHandler.RegisterRoutes(...)`

### Template routes

- `GET /api/v1/template-categories`
- `GET /api/v1/templates`
- `POST /api/v1/templates`
- `GET /api/v1/templates/:id`
- `PUT /api/v1/templates/:id`
- `GET /api/v1/templates/:id/versions`
- `POST /api/v1/templates/:id/versions`

### Generation routes

- `POST /api/v1/projects/:id/generation/runs`
- `GET /api/v1/projects/:id/generation/runs`
- `GET /api/v1/generation/runs/:id`
- `POST /api/v1/generation/runs/:id/retry`
- `POST /api/v1/generation/runs/:id/regenerate`
- `POST /api/v1/generation/runs/:id/cancel`

### Artifact routes

- `GET /api/v1/projects/:id/artifacts`
- `GET /api/v1/artifacts/:id`
- `GET /api/v1/artifacts/:id/content`
- `POST /api/v1/artifacts/:id/publish`
- `GET /api/v1/artifacts/:id/export`
- `POST /api/v1/artifacts/:id/feedback`

## 5. Generation runtime contract

## 5.1 Service boundaries

### `pkg/api/generation/service.go`

Responsible for:

- authorization
- input validation
- selecting source snapshot
- creating `generation_runs`
- invoking orchestrator or enqueueing future background execution

### `pkg/generation/orchestrator.go`

Responsible for:

- load template version
- build initial context plan
- construct system/runtime prompt envelope
- execute tool-capable model run
- validate output
- persist artifact

## 5.2 Recommended v1 synchronous/asynchronous behavior

Recommendation:

- request creates a `generation_run`
- run transitions immediately into async execution
- frontend polls run status

Why:

- generation latency will vary
- consistent with current task model
- supports future retries and observability

## 5.3 Storage rules

Store in PostgreSQL:

- metadata
- small text payloads up to a bounded size, for example 64 KB

Store in S3:

- large markdown outputs
- all diagram source payloads if preferred for consistency
- export derivatives
- debug context snapshots

## 6. Frontend route specification

Recommended new routes:

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/artifacts/page.tsx`
- `web/app/src/app/(dashboard)/templates/page.tsx`
- `web/app/src/app/(dashboard)/templates/[templateId]/page.tsx`
- `web/app/src/app/(dashboard)/artifacts/[artifactId]/page.tsx`

Update project nav in:

- `web/app/src/app/(dashboard)/layout.tsx`

Add items:

- `Studio`
- `Artifacts`
- global `Templates`

## 6.1 Frontend API client additions

Extend `web/app/src/lib/api.ts` with:

- template types
- generation run types
- artifact types
- endpoints:
  - `api.templates.*`
  - `api.generation.*`
  - `api.artifacts.*`

## 6.2 Page/component decomposition

### `/projects/[id]/studio/page.tsx`

Suggested local components:

- `GenerationTypeSwitcher`
- `TemplatePicker`
- `ScopePicker`
- `GenerationOptionsPanel`
- `ContextPlanPreview`
- `GenerationRunStatus`
- `ArtifactPreviewPanel`

State responsibilities:

- selected template/version
- generation mode
- target kind
- scope
- output language
- run creation and polling

### `/projects/[id]/artifacts/page.tsx`

Suggested local components:

- `ArtifactFilters`
- `ArtifactList`
- `ArtifactCard`

### `/artifacts/[artifactId]/page.tsx`

Suggested local components:

- `ArtifactHeader`
- `ArtifactOutline`
- `ArtifactPreview`
- `ArtifactMetaPanel`
- `ArtifactEvidencePanel`
- `ArtifactActions`

### `/templates/page.tsx`

Suggested local components:

- `TemplateFilters`
- `TemplateGrid`
- `TemplateCard`
- `TemplatePreviewDrawer`

### `/templates/[templateId]/page.tsx`

Suggested local components:

- `TemplateMetaForm`
- `TemplateVersionList`
- `TemplateEditorPane`
- `TemplatePreviewPane`
- `TemplateTestRunner`

## 6.3 Frontend type additions

Add TypeScript interfaces:

- `TemplateCategory`
- `Template`
- `TemplateVersion`
- `GenerationRun`
- `GenerationContextItem`
- `GenerationArtifact`
- `ArtifactContent`
- `GenerationRequestConfig`

## 7. Milestone-by-milestone implementation order

### Milestone A - Schema + backend read/write skeleton

- add migrations `004-010`
- add models
- add template CRUD service and APIs

### Milestone B - Generation run creation and artifact persistence

- add generation run APIs
- add orchestrator skeleton
- add artifact listing/detail APIs

### Milestone C - Frontend studio and template center

- add routes
- add API client
- add studio page
- add template center/editor

### Milestone D - Validation and preview depth

- markdown and mermaid validators
- artifact preview improvements
- export support

## 8. Open technical decisions

Decisions still to finalize during implementation:

- whether artifact content is always stored in S3 or conditionally inline
- whether generation execution lives inside API process initially or uses dedicated worker queue immediately
- which first LLM adapter is implemented

Recommended defaults:

- artifact text small enough: inline, otherwise S3
- v1 execution: API-triggered async goroutine or dedicated lightweight queue service if stability is a concern
- first provider: abstracted behind `pkg/llm` even if only one backend is initially wired
