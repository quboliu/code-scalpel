# 202603110552-artifact-delivery-and-generation-report-phase1 Design

## Options considered

### Option A: Persist a separate report artifact in the database

- Pros:
  - explicit persistence
  - could later support versioned report history
- Cons:
  - adds schema and lifecycle complexity
  - duplicates data already derivable from existing provenance records

### Option B: Generate the report on demand from existing provenance metadata

- Pros:
  - no schema migration
  - low-risk and fast to ship
  - always reflects the currently persisted run/context provenance
- Cons:
  - report is derived rather than stored
  - formatting logic moves into API layer/service

## Chosen approach

Choose Option B.

This phase should stay lightweight and auditable. The current system already stores enough provenance to synthesize a reliable report:

- generation run metadata
- source analysis job metadata
- context plan
- selected context items
- parent artifact lineage for revision runs

## Change list

- Add artifact download endpoint:
  - `GET /api/v1/artifacts/:id/download`
- Add generation report retrieval endpoint:
  - `GET /api/v1/artifacts/:id/report`
- Add generation report download endpoint:
  - `GET /api/v1/artifacts/:id/report/download`
- Extend artifact service to:
  - load related run/context metadata
  - synthesize a markdown generation report
  - resolve artifact body download content from inline or S3
- Extend Studio to:
  - show download actions for artifact and report
  - display the generation report inline for the latest artifact

## Report content design

The report will include:

- artifact identity
- generation run identity and status
- template and template version used
- source analysis job used
- source fingerprint used
- model provider/model name used
- whether graph insight snapshot was available
- context items included in the generation prompt/evidence set
- revision lineage when applicable
- a concise “data sources used” section with explicit source categories

## Compatibility impact

- No API breaking changes to existing routes
- New routes are additive
- No DB migration
- No change to existing artifact persistence contract

## Rollback plan

- Remove the new artifact download/report routes
- Revert Studio buttons/report panel
- Revert artifact service provenance rendering helpers

## Verification plan

- Build/test backend and frontend
- Verify artifact download for an existing artifact
- Verify report retrieval contains expected source categories
- Verify report download returns attachment content
- Re-run the existing `go-master.zip` Studio flow to confirm no regression
