# Knowledge Generation Run API Phase 1 - Verification

## Verification scope

This phase verifies:

- backend compilation
- route registration
- server deployment
- generation run create/list/detail API behavior
- one negative validation path

## Build and test

### Compile / package test

Command:

```bash
PATH=/usr/local/go/bin:$PATH /usr/local/go/bin/go test -buildvcs=false ./...
```

Result:

- passed
- note: the repository currently has no targeted Go test files for API services, so this command acted as a full-package compile and package test sweep

## Deployment

### Rebuild server image

Command:

```bash
docker compose -f deployments/docker-compose.yml build server
```

Result:

- passed
- server image rebuilt successfully with the new `pkg/api/generation` package

### Start required services

Command:

```bash
docker compose -f deployments/docker-compose.yml up -d postgres neo4j minio minio-init server
docker compose -f deployments/docker-compose.yml up -d server
```

Result:

- passed
- `postgres`, `neo4j`, `minio`, and `server` were restored after the system reboot
- workers also came back up once infrastructure dependencies were healthy

## Runtime status checks

### Health

Command:

```bash
curl -sS http://localhost:8080/health
```

Result:

```json
{"service":"code-scalpel-api","status":"healthy"}
```

### Container state

Observed:

- `codescalpel-server`: up
- `codescalpel-postgres`: up and healthy
- `codescalpel-neo4j`: up and healthy
- `codescalpel-minio`: up and healthy
- `codescalpel-worker*`: up

## API smoke verification

### Login

Command:

```bash
curl -sS -X POST http://localhost:8080/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@codescalpel.local","password":"Admin123456!"}'
```

Result:

- passed
- token returned for `admin@codescalpel.local`

### Existing verification fixtures

The smoke test reused existing persisted entities:

- project id: `38bbdaeb-491f-4292-9933-813566959cf0`
- template id: `1c5f6d6e-92f0-4331-87e0-a2d476eac0f8`
- template version id: `34502d1a-b6b9-4f27-9443-282339740368`

### Create generation run

Command:

```bash
curl -sS -X POST http://localhost:8080/api/v1/projects/38bbdaeb-491f-4292-9933-813566959cf0/generation/runs \
  -H "Authorization: Bearer <token>" \
  -H 'Content-Type: application/json' \
  -d '{
    "mode":"document",
    "target_kind":"module_deep_dive",
    "template_id":"1c5f6d6e-92f0-4331-87e0-a2d476eac0f8",
    "template_version_id":"34502d1a-b6b9-4f27-9443-282339740368",
    "output_language":"zh",
    "request_config":{
      "tone":"professional",
      "depth":"deep",
      "scope":{"packages":["runtime"]}
    }
  }'
```

Result:

- passed
- generation run created:
  - run id: `870eafb0-07d2-4ef7-be11-46be410e7e9c`
  - source job auto-selected: `05dfe368-6186-4ec8-bf89-af3f7fa93971`
  - source fingerprint persisted: `01fc85c1c2b7f426ad124a884c9e14ef:40749407`
  - initial status: `pending`

### List generation runs

Command:

```bash
curl -sS http://localhost:8080/api/v1/projects/38bbdaeb-491f-4292-9933-813566959cf0/generation/runs \
  -H "Authorization: Bearer <token>"
```

Result:

- passed
- returned the newly created run in project-scoped list output

### Get generation run detail

Command:

```bash
curl -sS http://localhost:8080/api/v1/generation/runs/870eafb0-07d2-4ef7-be11-46be410e7e9c \
  -H "Authorization: Bearer <token>"
```

Result:

- passed
- returned template summary and source job summary as designed

### Negative validation: invalid source job

Command:

```bash
curl -sS -w '\nHTTP_STATUS:%{http_code}\n' \
  -X POST http://localhost:8080/api/v1/projects/38bbdaeb-491f-4292-9933-813566959cf0/generation/runs \
  -H "Authorization: Bearer <token>" \
  -H 'Content-Type: application/json' \
  -d '{
    "mode":"document",
    "target_kind":"module_deep_dive",
    "template_id":"1c5f6d6e-92f0-4331-87e0-a2d476eac0f8",
    "template_version_id":"34502d1a-b6b9-4f27-9443-282339740368",
    "source_job_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
  }'
```

Result:

- passed
- response body: `{"error":"Source analysis job not found"}`
- HTTP status: `404`

## Route registration check

Observed in server logs:

- `GET /api/v1/generation/runs/:id`
- `POST /api/v1/projects/:id/generation/runs`
- `GET /api/v1/projects/:id/generation/runs`

## Limitations in verification

- no dedicated unit-test harness exists yet for generation services, so the strongest verification in this phase is compile sweep plus live API smoke
- no execution-path verification exists because run execution is intentionally out of scope for this phase
