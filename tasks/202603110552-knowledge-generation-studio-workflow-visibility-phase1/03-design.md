# Design: 202603110323-knowledge-generation-studio-workflow-visibility-phase1

## Options Considered

### Option A: Only expose workflow data inside raw markdown report

Pros:

- almost no frontend work

Cons:

- does not solve visibility
- users still need to inspect long markdown blocks

### Option B: Add a dedicated workflow strip to Studio using existing data

Pros:

- no backend change
- high value, low risk
- immediately improves operator visibility

Cons:

- requires some type parsing and UI composition

### Option C: Build a full execution monitor panel with live per-step polling state

Pros:

- strongest observability experience

Cons:

- over-scoped for phase1
- likely requires broader page redesign and tighter run polling semantics

## Selected Approach

Option B.

Studio will add lightweight workflow-visibility blocks backed by existing run/report data.

## UI Changes

### Latest Run Card

- Add a compact workflow strip for the latest run.
- Show current/latest known step status and duration.

### Artifact Overview Tab

- Add a “Workflow Snapshot” card for the selected artifact.
- Show four-step timeline with durations and key step metadata.

### Report Tab

- Reorder report presentation:
  - workflow summary
  - evidence coverage summary
  - data sources summary
  - raw markdown

This reduces long-scroll friction and makes execution logic visible before the raw report body.

## Data Handling

- Add typed frontend interfaces for workflow steps.
- Parse `GenerationRun.context_plan` defensively.
- Handle missing workflow steps by rendering an explicit empty state.

## Compatibility

- Fully backward compatible with older runs lacking workflow data.
- No API contract removal.

## Rollback

- Revert Studio page changes.
- Revert frontend type additions.
- Revert i18n additions.

## Verification Plan

- `npm --prefix web/app run build`
- reload Studio page
- verify latest run workflow summary appears for new runs
- verify selected artifact report shows workflow summary for:
  - a `rule-based` artifact
  - a `deepseek` artifact
