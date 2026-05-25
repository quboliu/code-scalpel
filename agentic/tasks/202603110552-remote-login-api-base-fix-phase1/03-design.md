# 202603110552-remote-login-api-base-fix-phase1 Design

## Options considered

### Option A: Change deployed env to a fixed LAN IP

- Pros:
  - simple for one machine
- Cons:
  - brittle if host IP changes
  - still requires environment-specific rebuild/redeploy

### Option B: Resolve API base at runtime in the browser

- Approach:
  - if configured API base points to `localhost`/`127.0.0.1`
  - and the page is opened from a non-local hostname
  - rewrite API host to the current page hostname while keeping backend port/path
- Pros:
  - works for local access and LAN access
  - minimal change
  - no backend changes
- Cons:
  - adds some client-side URL handling complexity

## Chosen approach

Choose Option B.

## Change list

- Replace static module-level API base constant with a runtime resolver
- Preserve explicit non-local API host values unchanged
- Only rewrite when config is clearly loopback-host based

## Compatibility impact

- No API surface change
- Existing callers continue to use `fetchApi(...)`

## Rollback plan

- Revert `web/app/src/lib/api.ts` to static base resolution
- Optionally pin `NEXT_PUBLIC_API_URL` to a concrete network-reachable host

## Verification plan

- frontend build passes
- frontend container redeploys successfully
- API base for `http://192.168.66.4:3000` resolves to `http://192.168.66.4:8080/api/v1`
- login request succeeds against the reachable backend
