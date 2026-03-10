# Frontend Layout Overhaul - Requirements

## Background

The current frontend has accumulated page-by-page layout decisions without a coherent shell, spacing system, or visual hierarchy. As a result:

- scrolling behavior is inconsistent between dashboard pages
- page headers, cards, and actions do not follow a shared information architecture
- authentication, landing, dashboard, and detail pages feel visually disconnected
- the UI quality does not meet the expected "simple, premium, efficient" standard

## Goals

- Establish a coherent frontend layout system across landing, auth, and dashboard experiences.
- Rebuild dashboard shell behavior so navigation remains stable while page content scrolls predictably.
- Upgrade the visual language to a cleaner, more premium, and more deliberate style.
- Improve readability and task efficiency for the main operator workflows.
- Keep current product capabilities and routes intact.

## Non-goals

- Rewriting backend APIs or changing business workflows.
- Replacing the graph canvas implementation.
- Introducing a full global dark mode system for the whole site.
- Redesigning every micro-interaction in secondary pages outside the main user flows.

## Inputs

- Existing Next.js app layout and page components under `web/app/src/app`
- Existing shared UI components under `web/app/src/components/ui`
- Current i18n strings under `web/app/src/lib/i18n.tsx`
- Existing deployed user flows: login, register, projects, project detail, upload, files, graph, observability

## Outputs

- Refactored global style foundation
- Refactored shared UI components for button/card/input primitives
- Refactored landing, auth, dashboard shell, and core dashboard pages
- Updated i18n copy where new labels are required

## Scope

Primary scope:

- `web/app/src/app/globals.css`
- `web/app/src/app/page.tsx`
- `web/app/src/app/login/page.tsx`
- `web/app/src/app/register/page.tsx`
- `web/app/src/app/(dashboard)/layout.tsx`
- `web/app/src/app/(dashboard)/projects/page.tsx`
- `web/app/src/app/(dashboard)/projects/new/page.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/page.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/upload/page.tsx`
- `web/app/src/app/(dashboard)/observability/page.tsx`
- selected shared UI components and supporting translations

Secondary consistency scope:

- ensure graph and file browser pages still fit the new shell and visual system

## Constraints

- Must follow repository workflow and document-first process.
- Must avoid breaking existing routing and primary operator workflows.
- Must preserve prior fixes for file browser scrolling, observability scrolling, and unchanged-source analysis confirmation.
- Must keep implementation deployable through the existing frontend build and Docker compose flow.

## Risks

- Shell changes can regress page scrolling or fixed sidebar behavior.
- Visual system changes can reduce contrast or readability if not validated.
- Broad page refactors can unintentionally break i18n coverage or responsive behavior.
- Reusing existing business components without structure cleanup can leave the redesign inconsistent.

## Acceptance Criteria

- Dashboard shell has stable navigation, predictable content scrolling, and consistent page framing.
- Landing/login/register/dashboard pages share one coherent visual system.
- Core operator pages feel less dense and more task-oriented, with clearer hierarchy and actions.
- Projects, project detail, upload, observability, graph, and files remain accessible and usable.
- Frontend production build passes.
- Updated deployment and verification evidence is recorded.
