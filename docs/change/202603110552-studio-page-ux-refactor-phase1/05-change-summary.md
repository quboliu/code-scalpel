# 202603110552-studio-page-ux-refactor-phase1 Change Summary

## What changed

- Reworked Studio from a long stacked document into a two-zone workspace
- Moved run creation, template snapshot, and recent run monitoring into the left rail
- Turned recent artifacts into selectable inspection cards
- Added tabbed artifact workspace on the right:
  - overview
  - content
  - report
  - activity
- Rebound feedback/revision actions to the currently selected artifact

## Why

- The previous page forced users to scroll through unrelated sections
- Important actions and inspection views were mixed together
- Artifact content/report blocks were too tall and dominated the page

## Files changed

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `web/app/src/lib/i18n.tsx`
- `docs/change/202603110552-studio-page-ux-refactor-phase1/*`

## Interface/config/data changes

- No backend API changes
- No data model changes
- No config changes

## Rollback

- Revert the Studio page file to the previous stacked layout
- Revert added i18n keys
- Rebuild and restart `frontend`

## Known limitations

- This phase focuses on information architecture and interaction clarity, not visual polish across the whole product
- Artifact selection is based on the recent artifact list already returned by the existing API, not a new paged browser
