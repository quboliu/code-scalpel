# Knowledge Generation Studio - Requirements

## Background

The platform already supports:

- project creation
- source ZIP upload
- analysis job execution
- knowledge graph exploration
- source file browsing

The next major capability is to convert those assets into professional deliverables:

- high-value source code interpretation documents
- high-value architecture diagrams, flowcharts, sequence diagrams, and related visuals

This capability depends on multi-source context assembly, model/tool orchestration, and strong template management.

## Goals

- Generate professional markdown-first code interpretation documents from graph data, source files, structured article templates, and system prompts.
- Generate professional diagram source files from graph data, source files, diagram templates, and system prompts.
- Support tool-driven multi-source context retrieval, effectively a repository-specific RAG orchestration layer.
- Provide first-class management for document templates and diagram templates, including categorization, versioning, previewing, and reuse.
- Preserve traceability from generated output back to project, source snapshot, template version, and generation inputs.

## Non-goals

- Implementing the full feature immediately in this phase.
- Replacing the existing graph explorer or file browser.
- Solving general-purpose chat use cases outside project-scoped generation.
- Building Word export in the first milestone.
- Introducing every diagram engine at once if a phased rollout is preferable.

## Inputs

- graph data from Neo4j and graph insight endpoints
- source archive contents and file previews from object storage
- project metadata
- markdown document templates
- diagram source templates for Mermaid / Graphviz / D2 / Excalidraw / Draw.io
- system prompts and generation policies
- user-scoped generation requests from the dashboard

## Outputs

- markdown interpretation documents
- diagram source files:
  - mermaid
  - graphviz dot
  - d2
  - excalidraw json
  - drawio xml
- generated artifacts with metadata, provenance, and revision lineage

## Scope

### In scope for architecture design

- backend domain model
- API surface design
- storage and data model design
- retrieval/tool orchestration design
- template management design
- generation workflow design
- frontend page architecture
- page-level UX and interaction flows

### Future implementation scope

- studio page
- template center
- artifact center
- generation runtime
- worker/job integration

## Constraints

- Must integrate with the existing project / upload / jobs / graph / files model.
- Must fit the current stack:
  - Go API + worker
  - PostgreSQL
  - Neo4j
  - S3/MinIO
  - Next.js frontend
- Must handle large repositories through bounded retrieval, not naive full-context prompting.
- Must support future model/tool evolution without locking the design to one provider.

## Risks

- naive context assembly will exceed token budgets and produce shallow output
- no provenance model will make generated outputs untrustworthy
- weak template management will collapse into prompt sprawl
- generating diagram code without validation will produce broken outputs
- mixing too many diagram engines in v1 will slow delivery and reduce quality

## Acceptance criteria

- a clear backend domain design exists for generation runs, templates, context snapshots, and artifacts
- a clear phased implementation plan exists
- a concrete data model exists for templates, runs, and outputs
- a concrete frontend information architecture exists for studio, templates, and artifacts
- interaction flows are specific enough to implement without rethinking the product model
