# 202603110552-artifact-delivery-and-generation-report-phase1 Requirements

## Background

The Studio flow can already create and display generation artifacts, but two delivery gaps remain:

1. users cannot directly download a generated artifact from the product
2. each generated artifact does not yet expose a clear companion report describing which data sources were used during generation

These gaps reduce usability for downstream sharing/audit and make it harder to trust or review generation provenance.

## Goals

- Add artifact download capability for generated artifacts.
- Add a generation report for each artifact that explains the data sources used during generation.
- Make both the artifact and the generation report accessible from Studio.
- Keep the implementation compatible with both inline-stored artifacts and object-storage-backed artifacts.

## Non-goals

- No database schema change in this phase.
- No new asynchronous report-generation pipeline.
- No export bundle/zip packaging beyond downloading the artifact body and its report.
- No redesign of generation provenance storage beyond reusing current run/context metadata.

## Inputs and Outputs

### Inputs

- Existing `generation_runs`, `generation_context_items`, `generation_artifacts`
- Existing artifact storage model: `inline_content` or `object_key`
- Existing Studio artifact card and content view

### Outputs

- API endpoint(s) for artifact download
- API endpoint(s) for generation report retrieval and download
- Studio UI actions to download artifact and report
- Studio UI section to inspect the generation report

## Impact Scope

- `pkg/api/artifact/*`
- `pkg/api/router.go`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`

## Constraints

- Must not break current artifact listing/content/feedback/revision flows.
- Must work for authenticated users with the same artifact visibility rules already in place.
- Must derive the generation report from current persisted metadata.

## Risks

- Report content may drift from actual execution semantics if provenance derivation is too implicit.
- Download handling must not regress for artifacts that move from inline to object storage later.
- Browser-side download logic must preserve authentication without exposing tokens in URLs.

## Acceptance Criteria

- Authorized users can download an artifact from Studio.
- Authorized users can retrieve a generation report for an artifact.
- The generation report clearly lists the data sources used for that artifact generation.
- Authorized users can download the generation report.
- Existing artifact content preview and feedback/revision flows remain functional.
