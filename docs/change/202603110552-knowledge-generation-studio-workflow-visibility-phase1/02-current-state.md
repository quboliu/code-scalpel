# Current State: 202603110323-knowledge-generation-studio-workflow-visibility-phase1

## Current Implementation Location

- Studio page:
  - `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- frontend API models:
  - `web/app/src/lib/api.ts`
- Studio copy:
  - `web/app/src/lib/i18n.tsx`

## Current Behavior

Studio already supports:

- generation run creation
- recent run listing
- artifact browsing
- artifact content viewing
- artifact report viewing
- feedback submission
- revision creation

However, workflow execution data is effectively hidden.

## Data Flow

1. Studio fetches generation runs through `api.generation.list(projectId)`.
2. Studio fetches selected artifact report through `api.artifacts.getReport(artifactId)`.
3. Both payloads already include workflow data on the backend side:
   - run `context_plan.workflow_steps`
   - report `workflow_steps`
4. Frontend currently does not parse or render those fields.

## Known Problems

- Recent runs show only top-level status badges.
- Latest run summary hides execution details behind a generic label.
- Report tab jumps from data sources directly to raw markdown.
- Users cannot distinguish:
  - active step
  - completed steps
  - expensive step
  - missing workflow data for old runs

## Relevant Models

- `GenerationRun.context_plan` is currently typed as `unknown`
- `ArtifactReportResponse` currently lacks `workflow_steps` in the frontend model

## Upstream and Downstream Impact

- Upstream backend already provides required data.
- Downstream impact is limited to Studio rendering and type definitions.
- No deployment or schema dependency blocks this phase.
