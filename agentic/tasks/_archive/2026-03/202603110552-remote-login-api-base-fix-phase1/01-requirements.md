# 202603110552-remote-login-api-base-fix-phase1 Requirements

## Background

The frontend currently works when opened locally on the host machine, but remote users opening the site via LAN IP such as `http://192.168.66.4:3000/login` cannot sign in successfully.

The likely cause is frontend API base resolution using `localhost`, which only works from the same machine as the backend.

## Goals

- Fix frontend API base resolution so remote browser access via host IP can log in successfully.
- Preserve local-development behavior.
- Avoid requiring manual frontend rebuilds for every hostname change where possible.

## Non-goals

- No backend auth logic changes.
- No user/account changes.
- No new proxy layer in this phase.

## Inputs and Outputs

### Inputs

- Current frontend API base logic in `web/app/src/lib/api.ts`
- Current frontend runtime environment using `NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1`

### Outputs

- Updated frontend API base resolution logic that works for remote browser access
- Verification that LAN-IP login requests resolve to the reachable backend host

## Impact Scope

- `web/app/src/lib/api.ts`
- potentially frontend deploy configuration verification

## Constraints

- Must keep current `/api/v1` path behavior.
- Must keep existing frontend API client usage unchanged for callers.

## Risks

- Overly aggressive hostname rewriting could break custom API base configurations.
- SSR/client differences must be handled safely.

## Acceptance Criteria

- Accessing the frontend from `http://192.168.66.4:3000/login` no longer tries to call `localhost:8080`.
- Login can succeed with the default account from a remote browser on the LAN.
