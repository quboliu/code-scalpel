# Knowledge Generation Studio Run UI Phase 1 - Requirements

## Background

The project now has backend generation-run APIs, but the Studio page still behaves like a preview-only shell.

Users can currently:

- choose a template
- choose output language
- write generation intent notes
- preview the selected template body

Users still cannot:

- submit a real generation run from the browser
- see the latest run state from the Studio page
- confirm that the backend run entity was created successfully

## Goal

Upgrade the existing Studio page into a real generation-run entry point.

This phase must allow browser users to:

- submit a generation run from `/projects/:id/studio`
- view the most recent runs for the project
- see the latest run status and metadata on the Studio page
- observe lightweight automatic refresh for run state

## Non-goals

This phase will not:

- implement actual generation execution
- render artifacts
- add artifact routes or pages
- add retry/regenerate/cancel UI
- redesign the entire Studio layout

## Inputs

From the Studio UI:

- selected mode
- selected template
- resolved template version
- output language
- generation goal text
- scope notes text

From the backend:

- project detail
- template detail
- template version preview
- generation run create/list/detail APIs

## Outputs

### UI outputs

- enabled submit action when required inputs exist
- success/error feedback after submit
- recent generation run status list
- latest run detail summary

### API outputs consumed

- created generation run response
- project-scoped generation run list
- generation run detail

## Scope

Impacted files are expected to be:

- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`

## Constraints

- must preserve the current Studio visual language rather than redesigning the page from scratch
- must not pretend that execution exists beyond backend run persistence
- must map current UI inputs into the existing backend create-run contract without introducing a wider backend change
- must keep the phase additive and focused on Studio only

## Risks

- current Studio UI has no dedicated `target_kind` input; mapping it incorrectly can produce unstable run metadata
- polling can become noisy if it refreshes forever on runs that remain `pending`
- users may misread `pending` as active execution instead of “accepted but not yet executed”

## Acceptance criteria

1. users can submit a generation run from the Studio page
2. the submit flow uses the current template version and backend generation-run API
3. the Studio page shows recent runs for the project
4. the latest run status is visible without leaving the page
5. the frontend build passes and the page is redeployed
6. browser/API smoke verification confirms Studio submission works end to end
