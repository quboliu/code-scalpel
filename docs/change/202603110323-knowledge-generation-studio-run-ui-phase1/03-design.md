# Knowledge Generation Studio Run UI Phase 1 - Design

## Candidate options

### Option A: add a larger Studio redesign together with run submission

Pros:

- more polished final page

Cons:

- mixes product redesign with functional wiring
- larger review surface
- higher risk of layout regressions

### Option B: wire submission and run status into the existing Studio shell

Pros:

- smallest path to real browser-usable behavior
- keeps focus on the mainline dependency chain
- preserves existing page structure

Cons:

- some fields remain pragmatic mappings rather than final domain UX

## Selected approach

Choose Option B.

This phase will:

- extend `api.ts` with generation run interfaces and endpoints
- replace the disabled generate button with a real submit mutation
- map current Studio fields into backend create-run payload
- show recent runs and latest run detail on the same page
- add lightweight auto-refresh for recent run state

## Request mapping

Studio request will map as follows:

- `mode` -> backend `mode`
- selected template ID -> backend `template_id`
- preview/default/latest version ID -> backend `template_version_id`
- selected template slug -> backend `target_kind`
- selected output language -> backend `output_language`
- `goal` and `scopeNotes` -> backend `request_config`

Reason for `target_kind` choice:

- the current UI has no dedicated target-kind field
- template slug is stable, short, and already represents the reusable generation preset identity

## UI changes

### Left panel

- keep existing inputs
- replace pending-only message with:
  - current phase explanation
  - submission success/error feedback
- enable submit button when a template version is resolvable

### Right panel

- keep template preview
- add latest run summary block
- add recent runs list under preview

## Polling behavior

- query project generation runs
- use a short refetch interval only when the latest run is in a non-terminal state
- still render correctly if all runs remain `pending`

## Compatibility impact

- additive frontend change only
- no backend contract changes
- no route additions beyond data usage of existing Studio page

## Rollback plan

1. remove generation methods/types from `api.ts`
2. remove Studio submit and run-status UI
3. restore the previous disabled-button state
4. rebuild and redeploy `frontend`

## Verification plan

- `npm run build` under `web/app`
- rebuild and redeploy `frontend`
- verify `/projects/:id/studio` returns `200`
- browser/API smoke:
  - open Studio
  - submit a generation run
  - verify recent runs list updates
  - verify latest run status is visible

## Known limitations after this phase

- runs may remain `pending` indefinitely because execution is still not implemented
- no artifact preview exists yet
- target-kind mapping is temporary until a richer Studio domain model is added
