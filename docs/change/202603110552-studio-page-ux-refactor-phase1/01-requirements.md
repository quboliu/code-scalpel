# 202603110552-studio-page-ux-refactor-phase1 Requirements

## Background

The current Studio page exposes the required capabilities, but the front-end experience has become difficult to use:

- actions are scattered across a long vertical flow
- browsing artifact data requires excessive scrolling
- latest-run/latest-artifact/feedback/revision/report sections compete for attention
- information hierarchy does not clearly separate "create", "monitor", and "inspect"

This phase focuses on front-end restructuring only.

## Goals

- Make Studio entry points and page logic clearer.
- Reduce long-form vertical scrolling for artifact inspection.
- Separate "create run", "monitor runs", and "inspect artifact" into clearer zones.
- Improve browsing of artifact content/report/feedback without changing backend behavior.

## Non-goals

- No backend API changes beyond consuming existing APIs.
- No data model changes.
- No redesign of non-Studio pages.

## Inputs and Outputs

### Inputs

- Existing Studio page functionality
- Existing artifact/run/report/feedback/revision APIs

### Outputs

- Refactored Studio page layout and interaction model
- Clearer artifact selection and artifact detail browsing
- Reduced scroll-heavy content presentation

## Impact Scope

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `web/app/src/lib/i18n.tsx`

## Constraints

- Existing Studio capabilities must remain available:
  - create run
  - cancel/retry
  - preview template
  - inspect artifact content
  - inspect generation report
  - submit feedback
  - create revision
  - download artifact/report

## Risks

- Reorganizing interactions may accidentally hide an action or break existing expectations.
- New stateful views (selected artifact/tab) must stay synchronized with query refreshes.

## Acceptance Criteria

- Users can understand the primary workflow without scanning the entire page.
- Artifact browsing no longer requires reading all sections in one long scroll.
- Recent artifacts can be browsed more intentionally than "latest only".
- Existing Studio actions remain reachable and functional.
