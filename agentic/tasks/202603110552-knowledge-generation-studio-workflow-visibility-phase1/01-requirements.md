# Requirements: 202603110323-knowledge-generation-studio-workflow-visibility-phase1

## Background

The generation runtime now persists structured workflow steps into `generation_runs.context_plan` and exposes them through artifact reports.

Studio still does not surface this information directly. Users can see:

- run status
- artifact content
- report markdown

But cannot quickly answer:

- which execution stage is currently active
- which stage dominated latency
- whether evidence retrieval actually ran
- how the latest selected artifact maps back to the execution timeline

## Goals

- Surface workflow-step visibility directly in Studio.
- Make latest run progress and selected artifact execution timeline understandable without raw API inspection.
- Preserve existing generation, artifact, feedback, and revision flows.

## Non-Goals

- No backend route changes.
- No database changes.
- No new workflow engine or agent orchestration.
- No redesign of the entire Studio page beyond the workflow visibility scope.

## Inputs

- `GenerationRun.context_plan.workflow_steps`
- `ArtifactReportResponse.workflow_steps`
- existing run/artifact/report data already loaded by Studio

## Outputs

- Studio UI shows a structured workflow timeline for:
  - latest run
  - selected artifact report
- report tab emphasizes workflow execution summary before raw markdown
- recent runs list becomes easier to scan by exposing step progress rather than only generic status

## Scope

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`

## Constraints

- Must remain compatible with older runs that do not have `workflow_steps`.
- Must not break current Studio interactions.
- Must support both `rule-based` and `deepseek` runs.

## Risks

- Older runs may have empty or differently shaped `context_plan`.
- New workflow UI can overcrowd the page if not structured carefully.
- Type mismatches may surface because current frontend models treat `context_plan` as `unknown`.

## Acceptance Criteria

- Latest run area shows step-level progress when workflow steps exist.
- Selected artifact overview/report surfaces workflow timings and status.
- Report tab no longer forces users to scroll raw markdown first to find execution data.
- Frontend build passes.
- Existing Studio page still loads and main actions still work.
