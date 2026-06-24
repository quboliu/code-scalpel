# Knowledge Generation Template API Phase 1 - Verification

## Build and test

### Formatting

Executed:

```bash
docker run --rm --user "$(id -u):$(id -g)" \
  -v /home/quboliu/WorkSpace/code-scalpel:/app \
  -w /app \
  golang:1.25.5-bookworm \
  bash -lc 'export PATH=/usr/local/go/bin:$PATH && gofmt -w pkg/api/router.go pkg/api/template/*.go'
```

Result:

- success

### Compile

Executed:

```bash
docker run --rm --user "$(id -u):$(id -g)" \
  -v /home/quboliu/WorkSpace/code-scalpel:/app \
  -w /app \
  golang:1.25.5-bookworm \
  bash -lc 'export PATH=/usr/local/go/bin:$PATH && mkdir -p /tmp/gocache /tmp/gopath && export GOCACHE=/tmp/gocache GOPATH=/tmp/gopath && go build -buildvcs=false ./cmd/server'
```

Result:

- success

### Test

Executed:

```bash
docker run --rm --user "$(id -u):$(id -g)" \
  -v /home/quboliu/WorkSpace/code-scalpel:/app \
  -w /app \
  golang:1.25.5-bookworm \
  bash -lc 'export PATH=/usr/local/go/bin:$PATH && mkdir -p /tmp/gocache /tmp/gopath && export GOCACHE=/tmp/gocache GOPATH=/tmp/gopath && go test -buildvcs=false ./...'
```

Result:

- success
- current repository contains no Go test files for the affected packages, so this mainly served as an all-package compile and linkage check

## Deployment

Executed:

```bash
docker compose -f deployments/docker-compose.yml up -d --build server
```

Result:

- `codescalpel-server` rebuilt and restarted successfully

## Runtime verification

### Health endpoints

Executed:

```bash
curl -sS http://localhost:8080/health
curl -sS http://localhost:8080/ready
```

Observed:

- `/health` returned HTTP `200` with `healthy`
- `/ready` returned HTTP `200` with connected PostgreSQL and Neo4j

### Authenticated template API flow

Verification account:

- email: `admin@codescalpel.local`
- password: `Admin123456!`

Executed flow:

1. login and obtain JWT
2. `GET /api/v1/template-categories`
3. `POST /api/v1/templates`
4. `GET /api/v1/templates`
5. `GET /api/v1/templates/:id`
6. `PUT /api/v1/templates/:id`
7. `POST /api/v1/templates/:id/versions`
8. `GET /api/v1/templates/:id/versions`
9. `GET /api/v1/templates/:id/versions/:versionId`
10. `GET /api/v1/templates/:id` again after version creation

Observed results:

- health: `200`
- categories: `200`, `total=0`
- create template: `201`
  - template id: `1c5f6d6e-92f0-4331-87e0-a2d476eac0f8`
  - initial visibility: `private`
- list templates: `200`, `total=1`
- get template before versions: `200`, `latest_version_no=0`
- update template: `200`
  - status became `active`
  - visibility became `public`
- create version: `201`
  - version id: `34502d1a-b6b9-4f27-9443-282339740368`
  - version no: `1`
  - `is_default=true`
- list versions: `200`, `total=1`
- get version: `200`
  - title: `v1 baseline`
- get template after version creation: `200`
  - `latest_version_no=1`
  - `default_version.version_no=1`
  - `latest_version.id=34502d1a-b6b9-4f27-9443-282339740368`

### Rejection verification

Executed:

- attempted `POST /api/v1/templates` with `visibility=system`

Observed:

- HTTP `400`
- request was rejected before persistence, as expected for this phase

## Notes

- `template_categories` currently has no seeded records, so the list endpoint returns an empty array
- when a template has no versions yet, the current service emits GORM `record not found` log lines while resolving default/latest version summaries; behavior is correct, but the log noise should be cleaned up in a later refinement

