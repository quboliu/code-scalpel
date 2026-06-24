# 202603110552-studio-page-ux-refactor-phase1 Current State

## Current implementation location

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`

## Current structure

The current page is effectively one long stacked document:

1. generation configuration
2. template preview
3. latest run
4. recent runs
5. latest artifact
6. artifact content
7. generation report
8. feedback form
9. revision form
10. recent feedback
11. recent artifacts

## Key issues

- The page is overly linear; users must scroll through unrelated sections to reach the one they need.
- "Latest artifact" is overloaded with:
  - metadata
  - downloads
  - content
  - report
  - feedback
  - revision
- Recent artifacts are only shown as passive cards and do not drive the inspection workspace.
- Long text areas (`artifact content`, `report body`) dominate the page height and push other actions far down.
- Run monitoring and artifact inspection are not visually separated.

## Related interactions

- Create generation run uses template/run inputs from the top of the page
- Feedback and revision currently always target the latest artifact
- Content/report are previewed inline as large blocks

## Opportunity

The existing data is sufficient for a better UX without backend change:

- recent artifact list can become a selector
- artifact inspection can use tabs
- create/monitor/inspect can be split into dedicated panels
