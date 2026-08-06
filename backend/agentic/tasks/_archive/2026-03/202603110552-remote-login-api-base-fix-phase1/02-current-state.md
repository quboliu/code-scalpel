# 202603110552-remote-login-api-base-fix-phase1 Current State

## Current implementation location

- `web/app/src/lib/api.ts`

## Current behavior

- `NEXT_PUBLIC_API_URL` is baked into the frontend image as:
  - `http://localhost:8080/api/v1`
- The API client normalizes this value at module load and uses it directly for browser requests.

## Verified symptom

- From the server itself:
  - `POST http://localhost:8080/api/v1/auth/login` succeeds
- From a remote browser opening:
  - `http://192.168.66.4:3000/login`
  - sign-in fails with `Unable to sign in. Please retry.`

## Root cause

- `localhost` in browser JavaScript refers to the end user's machine, not the server host.
- Therefore the remote browser attempts to call its own `localhost:8080`, where the Code Scalpel backend is not running.

## Related configuration

- frontend container env:
  - `NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1`

## Upstream/downstream impact

- login
- registration
- all authenticated frontend API calls
- any remote browser access via LAN IP or hostname
