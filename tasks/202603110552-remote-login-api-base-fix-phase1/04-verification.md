# 202603110552-remote-login-api-base-fix-phase1 Verification

## Backend sanity verification

```bash
curl -H 'Content-Type: application/json' \
  -d '{"email":"admin@codescalpel.local","password":"Admin123456!"}' \
  http://localhost:8080/api/v1/auth/login
```

Result:

- returned `200`
- confirms backend auth itself was healthy before the fix

## Frontend build verification

```bash
npm --prefix web/app run build
```

Result:

- passed

## Runtime API base resolution verification

A local script reproducing the new runtime resolver behavior was executed.

Result:

- for `http://192.168.66.4:3000` the resolved API base became:
  - `http://192.168.66.4:8080/api/v1`
- for `http://localhost:3000` the resolved API base remained:
  - `http://localhost:8080/api/v1`

This confirms the fix preserves local access while repairing LAN-IP access.

## Deployment verification

```bash
docker compose -f deployments/docker-compose.yml up -d --build frontend
```

Result:

- passed
- `codescalpel-frontend` restarted with the new API base resolver

## Route availability verification

```bash
curl -I http://localhost:3000/login
```

Result:

- frontend route remained available after redeploy

## Residual risks

- Final end-user confirmation still depends on a real browser opened from `http://192.168.66.4:3000`
- If a future deployment intentionally points `NEXT_PUBLIC_API_URL` to a non-loopback host, the resolver will leave that value unchanged by design
