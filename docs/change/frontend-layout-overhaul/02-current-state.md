# Frontend Layout Overhaul - Current State

## Current implementation locations

- Global visual tokens live in `web/app/src/app/globals.css`
- Landing page lives in `web/app/src/app/page.tsx`
- Auth pages live in `web/app/src/app/login/page.tsx` and `web/app/src/app/register/page.tsx`
- Dashboard shell lives in `web/app/src/app/(dashboard)/layout.tsx`
- Main dashboard pages live under `web/app/src/app/(dashboard)/projects`, `.../observability`, `.../graph`, and `.../files`
- Shared UI primitives live in `web/app/src/components/ui`

## Current code paths and layout model

### Global styling

- `globals.css` defines a soft teal/orange palette and a few utility classes such as `app-shell`, `app-card`, `app-kicker`, `app-title`, and `app-subtitle`
- The system is too thin to support consistent hierarchy across all page types

### Shared components

- `button.tsx`, `card.tsx`, and `input.tsx` are basic wrappers with limited visual and structural depth
- Components do not encode a clear design language, so pages compensate with ad hoc Tailwind classes

### Dashboard shell

- `web/app/src/app/(dashboard)/layout.tsx` uses a fixed-height shell with nested `overflow-hidden`
- The shell can work, but page content has to explicitly rebuild its own scroll container or it gets clipped
- Navigation and content density are functional but not premium, and the left rail lacks contextual structure

### Page-level composition

- Landing, auth, and dashboard pages use different composition patterns and surface treatments
- The projects page is list-centric but visually generic
- Project detail uses a sequence of cards with limited prioritization between next-step actions and job history
- Upload page is usable but visually plain and weakly guided
- Observability is information-rich but heavy and repetitive
- File browser and graph page are useful but visually disconnected from the rest of the product

## Data flow

- Page components fetch data using React Query through `web/app/src/lib/api.ts`
- UI rendering is mostly client-side and driven directly from page components
- There is no intermediate layout abstraction for page chrome, metrics, or hero headers

## Known issues relevant to this request

- The site lacks a unified information architecture
- Spacing and alignment vary notably between pages
- Scroll behavior is page-specific rather than systematic
- The current visual language feels generic and operationally noisy
- Cards overuse similar borders/backgrounds, making important actions insufficiently distinct

## Related modules and dependencies

- i18n strings are centralized in `web/app/src/lib/i18n.tsx`
- Prior fixes depend on the current dashboard shell:
  - file browser independent scrolling
  - observability page internal scrolling
- Button/card/input components are used broadly, so changes there have wide impact

## Upstream and downstream impact

- Upstream: no backend changes required
- Downstream: most dashboard pages will inherit the new shell and token system
- Deployment impact: frontend rebuild and compose redeploy required

## Conclusion

The problem is structural, not cosmetic. A credible fix requires:

- strengthening the shared style foundation
- rebuilding the dashboard shell hierarchy
- reworking key page compositions around a consistent page-header/content model
