# Knowledge Generation Template UI Phase 1 - Requirements

## Background

The backend template APIs are now deployed and verified. The next step required for browser-based validation is a minimal frontend surface for browsing templates, editing template metadata, creating template versions, and entering the knowledge generation studio from a project.

## Goals

- Add a browser-accessible template center page
- Add a browser-accessible template detail/editor page
- Add a browser-accessible project studio page that can select and preview templates
- Wire these pages to the deployed template APIs
- Expose navigation entry points from the dashboard shell

## Non-goals

- No generation-run submission in this phase
- No artifact preview or export in this phase
- No full WYSIWYG editor
- No diagram rendering runtime in this phase

## Inputs

- deployed template backend APIs under `/api/v1/templates` and `/api/v1/template-categories`
- current dashboard layout and styling system
- existing authenticated frontend API client in `web/app/src/lib/api.ts`

## Outputs

- `/templates`
- `/templates/[templateId]`
- `/projects/[id]/studio`
- dashboard navigation updates
- API client extensions for template endpoints

## Constraints

- Must preserve the current dashboard visual language
- Must remain usable on desktop and mobile
- Must not fake generation completion when generation APIs do not exist yet
- Must keep left navigation and page scroll behavior stable

## Risks

- Template version JSON fields are complex to edit with plain textareas
- Without generation-run APIs, the studio page can become misleading if not framed clearly
- Frontend state can drift after create/update unless query invalidation is handled correctly

## Acceptance criteria

- users can open `/templates` after login and see template cards
- users can create a template from the browser
- users can open `/templates/:templateId`, inspect metadata, update template metadata, and create versions
- users can open `/projects/:id/studio`, choose a template, and preview the selected version context
- dashboard navigation exposes Templates and Studio entry points
- frontend builds successfully and is redeployed

