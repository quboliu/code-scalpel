# 202603110552-remote-login-api-base-fix-phase1 Change Summary

## What changed

- Replaced the static frontend API base constant with a runtime resolver in:
  - `web/app/src/lib/api.ts`
- The resolver now:
  - keeps explicit non-loopback API hosts unchanged
  - preserves local `localhost` behavior
  - rewrites loopback-host API config to the current page hostname when the app is opened remotely

## Why

- The frontend was baked with `NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1`
- In a remote browser, `localhost` points to the user's own machine rather than the server host
- That caused login and all other API calls to fail from LAN access

## Files changed

- `web/app/src/lib/api.ts`
- `docs/change/202603110552-remote-login-api-base-fix-phase1/*`

## Interface/config/data changes

- No backend API change
- No DB change
- No auth logic change
- Frontend runtime URL resolution changed

## Rollback

- Revert `web/app/src/lib/api.ts` to the previous static base logic
- Rebuild and restart `frontend`

## Known limitations

- This fix assumes the backend stays reachable on the same host as the frontend, using the configured API port/path
