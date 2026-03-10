# Frontend Layout Overhaul - Change Summary

## What changed

- Reworked the global visual foundation in `web/app/src/app/globals.css`
- Updated the Tailwind primary palette in `web/app/tailwind.config.js`
- Refined shared UI primitives:
  - `web/app/src/components/ui/button.tsx`
  - `web/app/src/components/ui/card.tsx`
  - `web/app/src/components/ui/input.tsx`
  - `web/app/src/components/ui/language-toggle.tsx`
- Rebuilt the dashboard shell in `web/app/src/app/(dashboard)/layout.tsx`
- Refactored major frontend pages:
  - `web/app/src/app/page.tsx`
  - `web/app/src/app/login/page.tsx`
  - `web/app/src/app/register/page.tsx`
  - `web/app/src/app/(dashboard)/projects/page.tsx`
  - `web/app/src/app/(dashboard)/projects/new/page.tsx`
  - `web/app/src/app/(dashboard)/projects/[id]/page.tsx`
  - `web/app/src/app/(dashboard)/projects/[id]/upload/page.tsx`
  - `web/app/src/app/(dashboard)/observability/page.tsx`
- Re-toned the graph page visual system in `web/app/src/app/(dashboard)/projects/[id]/graph/graph.module.css`

## Why it changed

- The prior frontend lacked a coherent shell, visual hierarchy, and reliable layout rhythm.
- Multiple pages depended on ad hoc styling and page-specific spacing decisions.
- The redesign establishes one deliberate visual system and a more professional operator workflow layout.

## Interface / config / data impact

- No backend API changes
- No database changes
- Frontend style configuration changed:
  - Tailwind primary color scale updated
- No deployment script changes

## Rollback plan

If rollback is required:

1. Revert the frontend files changed by this task.
2. Rebuild the frontend image.
3. Redeploy with `docker compose -f deployments/docker-compose.yml up -d --build frontend`

## Known limitations

- Graph page behavior was visually re-themed, not structurally rewritten.
- File browser behavior was preserved intentionally; this task focused on system-wide layout and presentation.
- Final acceptance still benefits from browser-based visual review on desktop and mobile.
