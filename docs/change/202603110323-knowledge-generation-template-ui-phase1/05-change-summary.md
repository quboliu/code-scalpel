# Knowledge Generation Template UI Phase 1 - Change Summary

## What changed

- extended the frontend API client with template and template-version methods
- added dashboard navigation entry for `Templates`
- added project navigation entry for `Studio`
- added a template center page:
  - list templates
  - filter/search templates
  - create a template
- added a template detail page:
  - update template metadata
  - create new template versions
  - inspect version history
- added a project studio page:
  - choose template mode
  - choose a template
  - preview selected template revision
  - frame generation execution as pending

## Why this change was made

- the user explicitly wants to log in through the browser and validate the knowledge generation studio
- backend template APIs alone are not enough for that validation path
- this phase creates the first browser-usable surface for the studio domain

## Files changed

- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/layout.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/page.tsx`
- `web/app/src/app/(dashboard)/templates/page.tsx`
- `web/app/src/app/(dashboard)/templates/[templateId]/page.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `docs/change/202603110323-knowledge-generation-template-ui-phase1/01-requirements.md`
- `docs/change/202603110323-knowledge-generation-template-ui-phase1/02-current-state.md`
- `docs/change/202603110323-knowledge-generation-template-ui-phase1/03-design.md`
- `docs/change/202603110323-knowledge-generation-template-ui-phase1/04-verification.md`
- `docs/change/202603110323-knowledge-generation-template-ui-phase1/05-change-summary.md`
- `docs/change/202603110323-knowledge-generation-template-ui-phase1/06-closure.md`

## Interface and config changes

- no backend contract changes in this phase
- no config changes
- new frontend routes only

## Rollback

- remove the new frontend routes and nav links
- remove template methods from `web/app/src/lib/api.ts`
- rebuild and redeploy `frontend`

## Known limitations

- generation execution is not implemented yet
- the studio page is intentionally configuration-and-preview only
- template categories are still read-only and currently unseeded
- template card/detail copy is functional but not yet fully refined for richer editorial workflows

