# Knowledge Generation Studio Run UI Phase 1 - Closure

## Requirement completion

Status:

- completed for the scoped phase

This phase delivered a browser-usable Studio submission path on top of the existing generation-run backend.

## Acceptance check

| ID | Acceptance item | Status | Evidence |
| --- | --- | --- | --- |
| AC-1 | users can submit a generation run from the Studio page | Done | Studio page now calls generation create mutation using backend run APIs |
| AC-2 | submit flow uses current template version and backend run API | Done | selected preview version ID is sent as `template_version_id` |
| AC-3 | Studio shows recent runs for the project | Done | run list query added and rendered on the page |
| AC-4 | latest run status is visible on the page | Done | latest-run summary block added |
| AC-5 | frontend build passes and page redeploys | Done | `npm run build` passed and `frontend` image rebuilt/restarted |
| AC-6 | route-level verification confirms Studio is live | Done | `/projects/:id/studio` returned HTTP `200` after deployment |

## Verification evidence

- production build succeeded
- frontend container was rebuilt and restarted
- Studio route returned `200`
- backend generation-run APIs were already live and smoke-verified

## Remaining issues

- execution and artifact delivery are still not implemented
- runs can remain `pending`
- no dedicated artifact UI exists yet
- no automated browser click-through test exists yet

## Release recommendation

- suitable for internal browser validation
- suitable as the new mainline Studio entry point
- not yet the final end-user complete generation experience because execution and artifacts are still absent

## Next recommended step

- implement generation execution/orchestrator
- persist artifacts and expose artifact APIs
- then add artifact surfaces to the Studio and project navigation
