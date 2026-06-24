# Knowledge Generation Execution + Artifact Phase 1 Verification

## Verification scope

- backend compile/test integrity
- frontend production build integrity
- local deployment of updated server/frontend images
- live run execution lifecycle
- context item persistence
- artifact read API behavior
- Studio route availability after deployment

## Commands executed

### Backend compile/test

```bash
PATH=/usr/local/go/bin:$PATH /usr/local/go/bin/go test -buildvcs=false ./...
```

Result:

- passed

### Frontend production build

```bash
cd web/app
npm run build
```

Result:

- passed
- `/projects/[id]/studio` compiled successfully in Next.js production build

### Container image rebuild

```bash
docker compose -f deployments/docker-compose.yml build server frontend
```

Result:

- `code-scalpel-server:latest` rebuilt successfully
- `code-scalpel:latest` rebuilt successfully

### Deployment

```bash
docker compose -f deployments/docker-compose.yml up -d server frontend
docker compose -f deployments/docker-compose.yml ps
```

Result:

- `codescalpel-server` started with the new image
- `codescalpel-frontend` started with the new image
- dependent services (`postgres`, `neo4j`, `minio`) remained healthy

## Live verification evidence

### Server health

Command:

```bash
curl -sS http://localhost:8080/health
```

Result:

```json
{"service":"code-scalpel-api","status":"healthy"}
```

### Studio route availability

Command:

```bash
curl -sS -o /tmp/studio_after.html -w '%{http_code}\n' http://localhost:3000/projects/38bbdaeb-491f-4292-9933-813566959cf0/studio
```

Result:

- returned `200`
- HTML included Studio page chunk reference:
  - `/_next/static/chunks/app/(dashboard)/projects/%5Bid%5D/studio/page-2bc7588dcdd8d144.js`

### Login and create a fresh generation run

Authenticated with:

- email: `admin@codescalpel.local`
- password: `Admin123456!`

Created run:

- run id: `23ea98dd-2b5b-40a8-a015-c181157e38a6`
- project id: `38bbdaeb-491f-4292-9933-813566959cf0`
- template id: `1c5f6d6e-92f0-4331-87e0-a2d476eac0f8`
- template version id: `34502d1a-b6b9-4f27-9443-282339740368`
- source job id: `05dfe368-6186-4ec8-bf89-af3f7fa93971`

Initial response:

- run created in `pending`

Polling result:

- poll 1: `pending`
- poll 2: `success`

Terminal run detail showed:

- `status = success`
- `started_at = 2026-03-11T05:12:34Z`
- `completed_at = 2026-03-11T05:12:34Z`
- `context_plan.engine = rule-based`
- `context_plan.context_item_count = 4`
- `context_plan.insight_snapshot_available = true`

### Context item persistence

Command:

```bash
docker exec codescalpel-postgres psql -U postgres -d codescalpel -c "SELECT generation_run_id, COUNT(*) AS context_items FROM generation_context_items WHERE generation_run_id = '23ea98dd-2b5b-40a8-a015-c181157e38a6' GROUP BY generation_run_id;"
```

Result:

- `23ea98dd-2b5b-40a8-a015-c181157e38a6 | 4`

### Artifact list API

Command:

```bash
curl -sS "http://localhost:8080/api/v1/projects/38bbdaeb-491f-4292-9933-813566959cf0/artifacts?page=1&page_size=1" -H "Authorization: Bearer <token>"
```

Extracted result:

```json
{
  "total": 2,
  "artifact_id": "719215c1-9b2c-452e-8224-b41b5148b365",
  "title": "go-master-cli-e2e-20260310-111602 - 梳理 generation 與 artifact phase1 的執行鏈路",
  "engine": "rule-based",
  "run_status": "success"
}
```

### Artifact content API

Command:

```bash
curl -sS http://localhost:8080/api/v1/artifacts/719215c1-9b2c-452e-8224-b41b5148b365/content -H "Authorization: Bearer <token>"
```

Result:

- returned `storage = inline`
- returned markdown `inline_content`
- content included:
  - requested goal and scope notes
  - source analysis metadata
  - graph insight summary table
  - hotspot sections
  - explicit note that phase 1 does not call an external LLM

## Verification conclusion

- backend execution path works end-to-end
- successful runs now create both context items and artifacts
- artifact APIs are readable by authenticated users with project access
- Studio route is deployed and available

## Gaps in verification

- no browser automation was run against hydrated Studio UI
- no dedicated unit tests were added for processor/orchestrator internals in this phase
- no load/concurrency stress verification was performed for multi-run claiming
