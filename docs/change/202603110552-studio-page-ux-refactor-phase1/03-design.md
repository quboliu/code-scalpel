# 202603110552-studio-page-ux-refactor-phase1 Design

## Options considered

### Option A: Keep the single-column flow and only reduce spacing

- Pros:
  - minimal code change
- Cons:
  - does not fix the core information architecture problem

### Option B: Reframe the page as a workspace with selection + detail views

- Pros:
  - resolves navigation and browsing issues directly
  - keeps all capabilities while reducing scroll
  - makes artifacts/runs inspectable instead of just listed
- Cons:
  - requires more state and UI restructuring

## Chosen approach

Choose Option B.

## New page structure

- Left rail:
  - create run panel
  - template snapshot
  - recent runs compact monitor list
- Right workspace:
  - high-level summary tiles
  - artifact selector based on recent artifacts
  - artifact workspace tabs

## Artifact workspace

The selected artifact becomes the center of the inspection experience.

Tabs:

- `overview`
  - artifact metadata
  - download actions
  - short summary
- `content`
  - bounded scroll region for artifact content
- `report`
  - data sources list + bounded report body
- `activity`
  - recent feedback
  - feedback submission
  - revision creation

## Interaction changes

- Recent artifacts become clickable selectors rather than passive cards only.
- Feedback/revision actions operate on the currently selected artifact.
- Long content is kept inside bounded tab panels rather than pushing the whole page downward.

## Compatibility impact

- No API changes required
- Existing functionality preserved
- Front-end only change

## Rollback plan

- Revert Studio page to the current linear stacked layout
- Revert new i18n keys used by the refactor

## Verification plan

- Build frontend successfully
- Verify selected artifact switching updates content/report/feedback views
- Verify create run, cancel/retry, feedback, revision, and download actions remain wired
