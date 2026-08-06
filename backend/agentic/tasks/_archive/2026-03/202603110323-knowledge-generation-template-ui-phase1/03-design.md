# Knowledge Generation Template UI Phase 1 - Design

## Candidate options

### Option A: wait until generation APIs exist, then ship one large frontend milestone

- Pros:
  - fewer temporary states
- Cons:
  - no browser verification path now
  - backend progress remains invisible to users

### Option B: ship minimal template center and studio shell now

- Pros:
  - gives immediate browser-verifiable progress
  - frontend can validate the new backend APIs
  - future generation-run submission can slot into an existing studio surface
- Cons:
  - studio page is intentionally incomplete

## Selected approach

Choose Option B.

This phase will implement:

- dashboard nav entry: `Templates`
- project nav entry: `Studio`
- `/templates` with list, filters, and create form
- `/templates/[templateId]` with metadata panel, version list, and version creation form
- `/projects/[id]/studio` with template selection, context form, and template/version preview

This phase will defer:

- generate/run button submission
- artifact rendering
- markdown/diagram live rendering

## Page design

### `/templates`

Layout:

- hero header with template counts
- left/main area with template cards
- right rail with quick create form

Interactions:

- create template
- filter by kind
- client-side search
- jump to detail page after create

### `/templates/[templateId]`

Layout:

- top summary card
- left column for metadata editing
- right column for version creation
- lower section for version history

Interactions:

- update summary, visibility, status, tags
- create a new version with JSON payload editors
- inspect version payloads in the history list

### `/projects/[id]/studio`

Layout:

- left column: generation intent form
- right column: selected template preview and version summary

Interactions:

- choose mode and template
- select output language and provide generation intent notes
- preview default/latest version context
- show disabled action with explicit “generation execution comes next” framing

## Technical changes

- extend `web/app/src/lib/api.ts` with template types and methods
- add routes:
  - `web/app/src/app/(dashboard)/templates/page.tsx`
  - `web/app/src/app/(dashboard)/templates/[templateId]/page.tsx`
  - `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- update `web/app/src/app/(dashboard)/layout.tsx`
- add translation keys in `web/app/src/lib/i18n.tsx`

## Compatibility impact

- additive frontend change only
- no backend contract changes

## Rollback plan

- remove the three new routes
- remove template methods from `api.ts`
- remove nav items from the dashboard layout
- rebuild and redeploy `frontend`

## Verification plan

- `npm run build` under `web/app`
- rebuild `frontend` container
- verify `/login`, `/templates`, and `/projects/:id/studio` return HTTP `200`
- browser-style API smoke:
  - create template in UI-backed flow
  - update template metadata
  - create template version
  - open studio and verify selected template preview
