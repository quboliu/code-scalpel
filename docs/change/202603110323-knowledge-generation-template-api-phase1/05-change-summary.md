# Knowledge Generation Template API Phase 1 - Change Summary

## What changed

- added a new backend domain package: `pkg/api/template`
- added authenticated template category listing
- added template create/list/get/update APIs
- added template version create/list/get APIs
- registered the new routes in the main API router

## Why this change was made

- the knowledge generation studio cannot progress to browser-verifiable frontend pages without a real template backend
- templates and template versions are the minimal foundation for:
  - template center
  - studio template selection
  - future generation-run creation

## Files changed

- `pkg/api/template/dto.go`
- `pkg/api/template/service.go`
- `pkg/api/template/handler.go`
- `pkg/api/router.go`
- `docs/change/202603110323-knowledge-generation-template-api-phase1/01-requirements.md`
- `docs/change/202603110323-knowledge-generation-template-api-phase1/02-current-state.md`
- `docs/change/202603110323-knowledge-generation-template-api-phase1/03-design.md`
- `docs/change/202603110323-knowledge-generation-template-api-phase1/04-verification.md`
- `docs/change/202603110323-knowledge-generation-template-api-phase1/05-change-summary.md`
- `docs/change/202603110323-knowledge-generation-template-api-phase1/06-closure.md`

## Interface changes

New endpoints:

- `GET /api/v1/template-categories`
- `GET /api/v1/templates`
- `POST /api/v1/templates`
- `GET /api/v1/templates/:id`
- `PUT /api/v1/templates/:id`
- `GET /api/v1/templates/:id/versions`
- `POST /api/v1/templates/:id/versions`
- `GET /api/v1/templates/:id/versions/:versionId`

## Config or data changes

- no config changes
- no new migration files in this phase
- runtime now reads and writes the existing `template_categories`, `templates`, and `template_versions` tables

## Rollback

- remove `pkg/api/template`
- remove template route registration from `pkg/api/router.go`
- rebuild and redeploy `server`

## Known limitations

- category management is still read-only
- `system` visibility is intentionally blocked because there is still no admin-role model
- template deletion and publishing flows are not implemented yet
- normal “no version yet” template detail reads still generate noisy `record not found` logs

