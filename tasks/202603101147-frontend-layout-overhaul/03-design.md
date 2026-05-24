# Frontend Layout Overhaul - Design

## Candidate approaches

### Option A - Cosmetic patching

Change a few colors, shadows, and spacing values on existing pages.

Pros:

- low implementation cost
- lower regression risk

Cons:

- does not solve the inconsistent shell and scroll model
- keeps page composition fragmented
- unlikely to satisfy the request for a complete professional-grade overhaul

### Option B - Full frontend rewrite page by page

Rebuild every page and component in one pass.

Pros:

- maximum visual consistency

Cons:

- too large for one change set
- high regression risk
- unnecessary for backend-adjacent pages that already work functionally

### Option C - System-first overhaul with core flow coverage

Rebuild the design tokens, shared primitives, dashboard shell, and highest-traffic pages, while keeping functional secondary pages compatible.

Pros:

- fixes the structural problems
- delivers visible product-wide improvement
- contains regression scope to the core UX surface

Cons:

- some secondary pages will still rely on legacy local composition until later cleanup

## Selected approach

Option C.

This is the best fit because it solves the actual architectural issue without turning the change into an uncontrolled rewrite.

## Design principles

- Premium restraint: cleaner typography, quieter surfaces, stronger information hierarchy
- Operator efficiency: important actions and status should surface immediately
- Stable shell: navigation fixed, page content scrolls intentionally
- Consistent composition: every page should follow a shared header/body rhythm
- Atmospheric but controlled: background and accent treatment should be distinctive without becoming noisy

## Planned changes

### 1. Global foundation

- Replace the current color/shadow/radius tokens with a more refined neutral + bronze/slate system
- Add reusable utility classes for:
  - page frame
  - premium panel surfaces
  - section headers
  - stat tiles
  - subtle accent badges

### 2. Shared UI primitives

- Refine `Button` styles with stronger variants and more deliberate motion
- Refine `Card` surfaces to align with the new panel system
- Refine `Input` styling to match the new form language
- Refresh `LanguageToggle` to fit both marketing and dashboard surfaces

### 3. Dashboard shell

- Keep sidebar fixed and independently scrollable
- Improve sidebar structure with brand block, context labels, and quieter utility styling
- Make main content a stable viewport-bound column with a dedicated scrolling inner content area

### 4. Page composition overhaul

- Landing: editorial hero + metrics + capability sections with stronger visual identity
- Login/Register: split layout with atmospheric context panel and cleaner forms
- Projects: summary band + search + denser but more premium project cards
- New Project: guided form with clearer decision blocks
- Project Detail: action rail and job history hierarchy rebalanced
- Upload: stronger guided state transitions and more polished progress presentation
- Observability: more scannable sections, better section grouping, consistent metric styling

### 5. Compatibility

- Preserve current routes and business logic
- Keep graph and files behavior intact while letting them inherit the new shell and token system

## Data/interface/config changes

- No backend API changes
- No database changes
- No deployment configuration changes expected
- i18n message additions expected for new UI labels

## Compatibility impact

- Existing user flows remain the same
- Visual snapshots and spacing will change across the frontend
- Page-local styles may need minor follow-up cleanups in secondary pages

## Rollback plan

- Revert the frontend-only file set introduced by this change
- Rebuild the frontend container
- No data rollback required

## Verification plan

- Run frontend production build: `cd web/app && npm run build`
- Redeploy frontend container via docker compose
- Smoke-check:
  - landing page
  - login and register pages
  - projects list
  - project detail
  - upload flow page
  - file browser scroll behavior
  - observability scroll behavior
  - graph page accessibility under new shell
