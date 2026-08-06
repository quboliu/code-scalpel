# Knowledge Generation Studio - Design

## 1. Product framing

This feature should be implemented as a new product surface inside the dashboard:

- not a single "Generate" button
- not a generic chat page
- but a project-scoped **Knowledge Generation Studio**

Its responsibility is to transform repository assets into publishable deliverables with provenance.

## 2. Core product capabilities

### 2.1 Document generation

Generate markdown-first interpretation outputs such as:

- project overview
- module deep dive
- architecture interpretation
- call-chain analysis
- onboarding explainer
- design review memo

### 2.2 Diagram generation

Generate diagram source artifacts such as:

- system architecture diagram
- module dependency diagram
- sequence diagram
- execution flow diagram
- data flow diagram
- deployment topology diagram

Supported artifact formats should be phased:

- v1:
  - Markdown
  - Mermaid
- v2:
  - Graphviz DOT
  - D2
- v3:
  - Excalidraw JSON
  - Draw.io XML

### 2.3 Template management

Manage:

- document templates
- diagram templates
- template categories
- template versions
- template previews
- default templates / recommended templates

### 2.4 Retrieval and orchestration

The generation runtime must support:

- graph evidence retrieval
- source file retrieval
- project metadata retrieval
- template retrieval
- tool-based follow-up fetching during generation

This is effectively a repository-specific RAG + function-tools runtime.

## 3. Phased implementation plan

### Phase 1 - MVP

Objective:

- deliver real user value fast with the lowest-risk formats

Scope:

- Markdown document generation
- Mermaid diagram generation
- Template center for markdown + mermaid templates
- Generation studio
- Generation runs and saved artifacts
- Tool runtime for graph + files + project metadata + template fetch
- Artifact preview page

Why:

- Markdown and Mermaid already map well to source-controlled output
- They are human-editable and easy to validate
- They let the product prove the multi-source generation model before adding high-fidelity diagram engines

### Phase 2 - Diagram engine expansion

Scope:

- Graphviz
- D2
- diagram theme system
- validation and render pipeline per engine
- export to SVG / PNG when feasible

### Phase 3 - Template platform maturity

Scope:

- version compare
- test harness
- approval workflow
- project-level template overrides
- quality scoring / effectiveness metrics

### Phase 4 - Advanced generation quality

Scope:

- structured context planner
- evidence citation blocks
- self-check / repair pass
- multi-artifact generation packs
- scenario-specific presets

## 4. Backend architecture

## 4.1 New backend packages

Recommended packages:

- `pkg/api/generation`
- `pkg/api/template`
- `pkg/api/artifact`
- `pkg/generation`
- `pkg/generation/context`
- `pkg/generation/tools`
- `pkg/generation/templates`
- `pkg/generation/validators`
- `pkg/retrieval`
- `pkg/llm`

### Responsibilities

`pkg/api/generation`

- create generation run
- get run status
- list runs by project
- retry / regenerate

`pkg/api/template`

- CRUD templates
- list by type/category/tag
- manage versions
- preview template metadata

`pkg/api/artifact`

- list artifacts
- get artifact detail
- get artifact content
- export/download

`pkg/generation`

- orchestration entrypoint
- run lifecycle
- job dispatch integration

`pkg/generation/context`

- context planning
- source selection
- graph summary selection
- token budgeting

`pkg/generation/tools`

- tool definitions exposed to the model runtime
- authorization-aware tool execution

`pkg/generation/templates`

- template loading
- version resolution
- slot interpolation
- template validation

`pkg/generation/validators`

- markdown structure validation
- mermaid syntax validation
- dot/d2 validation in later phases

`pkg/retrieval`

- graph retriever
- file retriever
- hybrid ranking / scope assembly

`pkg/llm`

- model adapter abstraction
- system prompt composition
- tool-call bridge
- provider-specific response normalization

## 4.2 Generation execution model

Recommendation:

- model generation should use a **new generation job type**, not overload analysis jobs

Two reasonable options:

### Option A - Reuse `jobs` table with a type column

Pros:

- reuses queue infrastructure

Cons:

- mixes analysis and generation semantics
- complicates existing observability and worker assumptions

### Option B - Add dedicated generation run + generation task model

Pros:

- cleaner domain
- supports richer provenance and output lifecycle

Cons:

- introduces new tables and queue mapping

Selected recommendation:

- Option B

Implementation shape:

- `generation_runs` = business record
- `generation_tasks` = queue-executable units

This keeps the existing analysis pipeline stable.

## 4.3 Data model

### templates

Purpose:

- stable template identity

Suggested columns:

| column | type | notes |
|---|---|---|
| id | uuid | primary key |
| kind | varchar(32) | `document` / `diagram` |
| engine | varchar(32) | `markdown` / `mermaid` / `graphviz` / `d2` / `excalidraw` / `drawio` |
| category_id | uuid | FK to categories |
| name | varchar(255) | display name |
| slug | varchar(255) | stable key |
| summary | text | short description |
| tags | jsonb | searchable labels |
| status | varchar(32) | draft / active / archived |
| visibility | varchar(32) | system / org / project |
| owner_id | uuid nullable | author |
| created_at | timestamptz |  |
| updated_at | timestamptz |  |

### template_versions

Purpose:

- immutable template content revisions

Suggested columns:

| column | type | notes |
|---|---|---|
| id | uuid | primary key |
| template_id | uuid | FK |
| version_no | integer | monotonic |
| title | varchar(255) | optional human version title |
| system_prompt | text | system prompt fragment |
| instruction_prompt | text | task prompt body |
| content_schema | jsonb | section schema / variable definitions |
| template_body | text | markdown template or diagram source skeleton |
| theme_config | jsonb | colors, spacing, icon style |
| validation_rules | jsonb | output constraints |
| is_default | boolean | default version |
| created_by | uuid | user |
| created_at | timestamptz |  |

### template_categories

Purpose:

- structured browsing

Suggested columns:

| column | type | notes |
|---|---|---|
| id | uuid | primary key |
| kind | varchar(32) | document / diagram |
| name | varchar(255) | |
| slug | varchar(255) | |
| parent_id | uuid nullable | optional tree |
| sort_order | integer | |

### generation_runs

Purpose:

- top-level user request and provenance anchor

Suggested columns:

| column | type | notes |
|---|---|---|
| id | uuid | primary key |
| project_id | uuid | FK |
| requested_by | uuid | user |
| mode | varchar(32) | `document` / `diagram` / `bundle` |
| target_kind | varchar(64) | architecture_overview / module_explainer / sequence_diagram etc |
| status | varchar(32) | pending / planning / running / validating / success / failed / cancelled |
| template_id | uuid | FK |
| template_version_id | uuid | FK |
| source_job_id | uuid nullable | latest analysis job used |
| source_fingerprint | varchar(128) | source snapshot id |
| model_provider | varchar(64) | future-proof |
| model_name | varchar(128) | |
| language | varchar(16) | output language |
| request_config | jsonb | user controls |
| context_plan | jsonb | selected evidence plan |
| error_message | text | |
| started_at | timestamptz | |
| completed_at | timestamptz | |
| created_at | timestamptz | |
| updated_at | timestamptz | |

### generation_context_items

Purpose:

- store selected evidence references for traceability

Suggested columns:

| column | type | notes |
|---|---|---|
| id | uuid | primary key |
| generation_run_id | uuid | FK |
| source_type | varchar(32) | graph_node / graph_edge / graph_insight / file / project_meta / prompt_fragment |
| source_key | text | stable reference |
| title | text | display label |
| score | numeric | retrieval score |
| payload | jsonb | lightweight snapshot |
| order_no | integer | inclusion order |

### generation_artifacts

Purpose:

- generated outputs

Suggested columns:

| column | type | notes |
|---|---|---|
| id | uuid | primary key |
| generation_run_id | uuid | FK |
| project_id | uuid | FK |
| artifact_type | varchar(32) | document / diagram / bundle_index |
| engine | varchar(32) | markdown / mermaid / graphviz / d2 / excalidraw / drawio |
| title | varchar(255) | |
| summary | text | short description |
| status | varchar(32) | draft / published / archived |
| object_key | text nullable | large payload in S3 |
| inline_content | text nullable | small payload shortcut |
| rendered_meta | jsonb | render and export metadata |
| preview_text | text | search preview |
| version_no | integer | artifact revision sequence |
| parent_artifact_id | uuid nullable | revision lineage |
| created_by | uuid | |
| created_at | timestamptz | |
| updated_at | timestamptz | |

### generation_feedback

Purpose:

- quality loop and future optimization

Suggested columns:

| column | type | notes |
|---|---|---|
| id | uuid | primary key |
| generation_run_id | uuid | FK |
| artifact_id | uuid | FK |
| user_id | uuid | |
| rating | integer | e.g. 1-5 |
| feedback_type | varchar(32) | useful / inaccurate / incomplete / broken_format |
| comment | text | |
| created_at | timestamptz | |

## 4.4 Storage model

Recommended payload storage:

- PostgreSQL stores metadata and small inline bodies
- S3/MinIO stores large artifact payloads and render exports

Suggested object key patterns:

- `generation/templates/<template-id>/v<version>/preview.<ext>`
- `generation/artifacts/<project-id>/<run-id>/<artifact-id>/source.<ext>`
- `generation/artifacts/<project-id>/<run-id>/<artifact-id>/render/<format>`
- `generation/debug/<run-id>/context-plan.json`

## 4.5 Retrieval and tool runtime

### Tool catalog

The model runtime should not receive the entire repository upfront. It should receive:

- a system policy
- a template
- an initial context plan
- access to bounded tools

Recommended tools:

| tool | purpose |
|---|---|
| `get_project_summary` | project metadata and latest analysis snapshot |
| `list_top_graph_insights` | hot packages/files/functions and summary stats |
| `get_graph_neighbors` | incoming/outgoing relationships for a node |
| `get_graph_call_chain` | bounded path retrieval |
| `list_files` | scoped file tree retrieval |
| `read_file` | read file content with truncation controls |
| `read_files_batch` | fetch a small set of files together |
| `get_template_metadata` | inspect selected template structure |
| `search_context_items` | future semantic retrieval endpoint |

### Retrieval policy

Generation should use two phases:

1. **Context planning**
   - determine candidate evidence from graph insights, project metadata, and user scope
2. **Tool-driven fill**
   - allow the model/runtime to fetch additional bounded detail as needed

### Context budgeting

The context assembler should explicitly track:

- token estimate per item
- selected items
- omitted items
- rationale

This makes runs explainable and debuggable.

## 4.6 Validation and output repair

Generation should include validation before success:

- markdown:
  - required headings present
  - no empty major sections
- mermaid:
  - parse/render check
- graphviz/d2 later:
  - syntax validation
- excalidraw/drawio later:
  - JSON/XML structure validation

If validation fails:

- mark run as `validating`
- invoke a bounded repair pass
- only then mark success or failed

## 4.7 API design

### Generation APIs

Recommended routes:

- `POST /api/v1/projects/:id/generation/runs`
- `GET /api/v1/projects/:id/generation/runs`
- `GET /api/v1/generation/runs/:run_id`
- `POST /api/v1/generation/runs/:run_id/retry`
- `POST /api/v1/generation/runs/:run_id/regenerate`
- `POST /api/v1/generation/runs/:run_id/cancel`

### Artifact APIs

- `GET /api/v1/projects/:id/artifacts`
- `GET /api/v1/artifacts/:artifact_id`
- `GET /api/v1/artifacts/:artifact_id/content`
- `POST /api/v1/artifacts/:artifact_id/publish`
- `GET /api/v1/artifacts/:artifact_id/export`

### Template APIs

- `GET /api/v1/templates`
- `POST /api/v1/templates`
- `GET /api/v1/templates/:template_id`
- `PUT /api/v1/templates/:template_id`
- `POST /api/v1/templates/:template_id/versions`
- `GET /api/v1/templates/:template_id/versions`
- `GET /api/v1/template-categories`

## 5. Frontend information architecture

## 5.1 Navigation model

Recommended dashboard additions:

- global:
  - `Templates`
  - `Artifacts`
- project-scoped:
  - `Studio`
  - `Artifacts`

Recommended project sidebar:

- Overview
- Upload
- Graph
- Files
- Studio
- Artifacts

## 5.2 Page map

### A. Generation Studio

Route:

- `/projects/[id]/studio`

Purpose:

- create a generation run from template + scope + options

Layout:

- left rail:
  - generation type
  - template picker
  - scope selector
  - advanced settings
- center:
  - template structure preview
  - context plan preview
  - run state / logs
- right preview:
  - rendered markdown / diagram preview
  - source view toggle

Core panels:

- generation type switcher
- template selector
- preset selector
- context scope picker
- tone/depth/output controls
- estimated context size
- generation timeline/log
- live preview

### B. Artifact List

Route:

- `/projects/[id]/artifacts`
- optional global `/artifacts`

Purpose:

- browse previously generated outputs

Layout:

- top filters:
  - type
  - engine
  - template
  - date
  - author
- body:
  - artifact cards or table

### C. Artifact Detail

Route:

- `/artifacts/[artifactId]`

Purpose:

- preview, inspect provenance, export, revise

Layout:

- left:
  - outline / sections / layers
- center:
  - main preview
- right:
  - metadata
  - context evidence list
  - generation config
  - actions

### D. Template Center

Route:

- `/templates`

Purpose:

- browse and manage templates

Layout:

- search + filters
- category tabs
- template cards
- quick preview drawer

### E. Template Editor

Route:

- `/templates/[templateId]`
- `/templates/new`

Purpose:

- edit templates and test them

Layout:

- left:
  - metadata
  - variables
  - validation rules
- center:
  - editor
- right:
  - sample data
  - preview
  - test run result

## 5.3 Interaction flow

### Flow 1 - Create a document

1. user opens project studio
2. selects `document`
3. chooses template such as `module-deep-dive`
4. selects scope:
   - package
   - files
   - graph hotspot
5. configures language/tone/depth
6. system builds context plan preview
7. user confirms
8. run starts
9. right preview updates when artifact is ready
10. user saves, exports, or regenerates

### Flow 2 - Create a diagram

1. user selects `diagram`
2. chooses engine and template
3. chooses diagram kind
4. selects scope and emphasis
5. system assembles graph/file evidence
6. runtime generates diagram source
7. validator checks syntax/renderability
8. preview panel renders
9. user can export or regenerate

### Flow 3 - Create a reusable template

1. user opens template center
2. clicks create template
3. chooses kind and engine
4. defines metadata, category, tags
5. edits system prompt + template body + theme config
6. runs test generation against sample project data
7. publishes template version

## 5.4 Page design recommendations

### Studio visual direction

This page should look like a production workspace, not a settings form.

Recommended composition:

- fixed left configuration rail
- central working surface
- fixed right preview rail
- top context status strip

Recommended visual priorities:

- show the selected template and scope clearly
- show the system's planned evidence before generation
- keep preview visible at all times

### Artifact detail visual direction

- premium reading canvas for markdown
- render-first preview for diagrams
- provenance side panel should feel audit-oriented, not noisy

### Template center visual direction

- gallery + metadata hybrid
- templates should feel like product assets, not plain rows

## 6. Implementation sequencing

### Milestone 1

- DB schema for templates, runs, artifacts
- backend CRUD for templates
- generation run creation API
- basic orchestrator using project + graph insights + file tools
- markdown + mermaid validators
- studio page skeleton

### Milestone 2

- artifact list/detail pages
- template center and template editor
- saved context evidence model
- export/download

### Milestone 3

- graphviz + d2
- presets
- feedback loop
- run history analytics

## 7. Risk controls

- keep v1 formats narrow
- store provenance for every run
- validate outputs before success
- separate generation runs from analysis jobs
- keep model access behind bounded tools rather than raw repository dumps
