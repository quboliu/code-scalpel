# Change Summary: 202603110323-knowledge-generation-studio-workflow-visibility-phase1

## What Changed

- Added typed frontend support for workflow steps and evidence coverage.
- Refactored Studio page to surface workflow execution status directly.
- Reordered the report experience so execution summary appears before raw markdown.

## Why

Before this change, workflow-step data existed in the backend but remained effectively hidden from operators. Users had to infer execution progress from coarse run status or inspect raw API payloads.

This change makes Studio behave more like an execution workspace and less like a passive artifact viewer.

## Files Changed

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `docs/change/202603110323-knowledge-generation-studio-workflow-visibility-phase1/04-verification.md`
- `docs/change/202603110323-knowledge-generation-studio-workflow-visibility-phase1/05-change-summary.md`
- `docs/change/202603110323-knowledge-generation-studio-workflow-visibility-phase1/06-closure.md`

## Interface Impact

No backend API changes were required.

Frontend model additions:

- `WorkflowStep`
- `ArtifactReportEvidenceCoverage`
- `ArtifactReportResponse.workflow_steps`
- `ArtifactReportResponse.evidence_coverage`

## Rollback

If needed, rollback consists of reverting the three frontend files above and redeploying the frontend container.

## Known Limits

- Studio still does not show a continuously animating per-step live state while a single run is in flight; it relies on the existing polling cadence.
- Workflow rendering remains scoped to Studio and is not yet surfaced on the project overview page.
