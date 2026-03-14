# Knowledge Generation Studio Run UI Phase 1 - Change Summary

## What changed

- extended the frontend API client with generation run types and methods
- upgraded the Studio page from preview-only to real generation-run submission
- mapped current Studio fields into backend `generation/runs` payloads
- added recent generation run status display on the Studio page
- added lightweight automatic refresh for the project run list
- updated Studio copy to reflect the new phase boundary

## Why this change was made

- the backend generation-run entity now exists, so leaving Studio as a disabled shell became the mainline product gap
- users need a browser-visible way to create and inspect generation runs before execution/artifact work continues

## Files changed

- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `docs/change/202603110323-knowledge-generation-studio-run-ui-phase1/01-requirements.md`
- `docs/change/202603110323-knowledge-generation-studio-run-ui-phase1/02-current-state.md`
- `docs/change/202603110323-knowledge-generation-studio-run-ui-phase1/03-design.md`
- `docs/change/202603110323-knowledge-generation-studio-run-ui-phase1/04-verification.md`
- `docs/change/202603110323-knowledge-generation-studio-run-ui-phase1/05-change-summary.md`
- `docs/change/202603110323-knowledge-generation-studio-run-ui-phase1/06-closure.md`

## Interface impact

- no backend contract changes
- frontend now consumes:
  - `POST /api/v1/projects/:id/generation/runs`
  - `GET /api/v1/projects/:id/generation/runs`
  - `GET /api/v1/generation/runs/:id`

## Data mapping notes

- `target_kind` currently reuses the selected template `slug`
- `goal` and `scopeNotes` are stored inside `request_config`

## Rollback

- remove generation methods/types from `web/app/src/lib/api.ts`
- remove submit/status UI from the Studio page
- restore the previous disabled-button state
- rebuild and redeploy `frontend`

## Known limitations

- runs may remain `pending` because execution is still not implemented
- no artifact list or preview exists yet
- no browser automation verification exists yet for click-through submission
- `target_kind` still uses the temporary template-slug mapping
