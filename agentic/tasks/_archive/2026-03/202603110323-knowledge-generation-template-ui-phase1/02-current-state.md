# Knowledge Generation Template UI Phase 1 - Current State

## Current implementation locations

- dashboard shell: `web/app/src/app/(dashboard)/layout.tsx`
- frontend API client: `web/app/src/lib/api.ts`
- translations: `web/app/src/lib/i18n.tsx`
- no existing template pages or studio pages under `web/app/src/app/(dashboard)`

## Existing frontend patterns to follow

- pages use React Query for data loading and mutation
- dashboard pages use `app-page`, `app-hero-panel`, and `Card` primitives
- auth is handled globally by the dashboard layout and `useAuthStore`

## Current gaps

- no navigation entry for template management
- no browser path for the knowledge generation studio
- no API client methods for templates
- no UI for creating template versions

## Relevant upstream and downstream dependencies

- upstream:
  - authenticated dashboard session
  - template backend APIs
- downstream:
  - later generation-run UI submission
  - artifact browsing

## Constraints to preserve

- current layout scrolling fixes must not regress
- existing project pages and observability pages must remain accessible
- the frontend must remain honest about not yet supporting actual generation execution

