# Knowledge Generation Studio Run UI Phase 1 - Current State

## Current implementation locations

- Studio page: `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- frontend API client: `web/app/src/lib/api.ts`
- translations: `web/app/src/lib/i18n.tsx`
- backend run APIs:
  - `POST /api/v1/projects/:id/generation/runs`
  - `GET /api/v1/projects/:id/generation/runs`
  - `GET /api/v1/generation/runs/:id`

## Current Studio behavior

The page currently:

- loads project detail
- loads templates
- loads template preview version
- allows entering goal and scope notes
- shows an explicit “execution pending” notice
- keeps the generate button disabled

## Data flow today

1. user opens Studio
2. frontend loads project and template data
3. user configures inputs
4. no submit happens
5. no run list or status query happens

## Known gaps

- `api.ts` has no generation-run TypeScript types
- `api.ts` has no generation-run methods
- Studio cannot create runs
- Studio does not query existing runs
- Studio does not surface latest run status

## Existing constraints from backend

- create-run requires:
  - `mode`
  - `target_kind`
  - `template_id`
  - `template_version_id`
- `goal` and `scopeNotes` are not top-level backend fields and must be carried inside `request_config`
- runs currently remain `pending` because execution is still not implemented

## Upstream and downstream impact

### Upstream

- template detail/default or latest version resolution
- backend run APIs

### Downstream

- future execution progress UI
- future artifact preview UI
- future retry/cancel controls

## Current product limitation

The product already has a real backend run entity but still presents Studio as a mock shell. That mismatch is now the primary usability gap on the main feature path.
