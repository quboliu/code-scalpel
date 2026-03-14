# 202603110552-artifact-delivery-and-generation-report-phase1 Verification

## Build verification

### Backend

```bash
PATH=/usr/local/go/bin:$PATH /usr/local/go/bin/go test -buildvcs=false ./...
```

Result:

- passed

### Frontend

```bash
npm --prefix web/app run build
```

Result:

- passed

### Formatting

```bash
PATH=/usr/local/go/bin:$PATH /usr/local/go/bin/gofmt -w pkg/api/artifact/dto.go pkg/api/artifact/service.go pkg/api/artifact/handler.go pkg/api/router.go
```

Result:

- passed

## Local deployment verification

Rebuilt and restarted services:

```bash
docker compose -f deployments/docker-compose.yml up -d --build server frontend
```

Result:

- passed
- `codescalpel-server` restarted with the new artifact routes
- `codescalpel-frontend` restarted with the new Studio UI

## Live API smoke verification

Smoke target:

- project id: `1a260ad5-d9cf-4da3-bd17-1e792009d7e2`
- artifact id: `e700de54-831d-4f98-ae77-275c4edec1fe`
- default input lineage: `/home/quboliu/Downloads/go-master.zip`

### Generation report retrieval

```bash
GET /api/v1/artifacts/e700de54-831d-4f98-ae77-275c4edec1fe/report
```

Result:

- returned `200`
- returned markdown report content
- returned explicit `data_sources` list including:
  - generation request
  - source analysis job
  - graph insight snapshot
  - template version
  - revision parent artifact
  - persisted context-item source categories

### Artifact download

```bash
GET /api/v1/artifacts/e700de54-831d-4f98-ae77-275c4edec1fe/download
```

Result:

- returned `200`
- response header included:
  - `Content-Disposition: attachment`
  - `Content-Type: text/markdown; charset=utf-8`
- downloaded artifact body size: `5173` bytes

### Generation report download

```bash
GET /api/v1/artifacts/e700de54-831d-4f98-ae77-275c4edec1fe/report/download
```

Result:

- returned `200`
- response header included:
  - `Content-Disposition: attachment; filename="go-master-e2e-20260311-033442-go-master-v2-generation-report.md"`
  - `Content-Type: text/markdown; charset=utf-8`
- downloaded report body size: `2898` bytes

## Verification evidence summary

- backend compiles and routes are live
- frontend builds successfully with the new Studio report/download UI
- artifact download works for a real generated artifact
- generation report retrieval works for a real generated artifact
- generation report download works for a real generated artifact

## Residual risks

- current Studio verification is build/runtime level; visual layout still benefits from manual browser inspection
- generated report is synthesized on demand from persisted provenance metadata, so it reflects stored records rather than a separately persisted report snapshot
