# Knowledge Generation DeepSeek Phase 1 Verification

## Verification scope

- DeepSeek credential loading and direct API reachability
- backend compile/test integrity
- frontend production build integrity
- docker deployment with runtime secret injection
- image secret hygiene
- generation run default provider selection
- model-backed artifact persistence

## Official API reference used

- DeepSeek Quick Start: https://api-docs.deepseek.com/
- DeepSeek Chat Completions: https://api-docs.deepseek.com/api/create-chat-completion

## Commands executed

### Backend test

```bash
PATH=/usr/local/go/bin:$PATH /usr/local/go/bin/go test -buildvcs=false ./...
```

Result:

- passed

### Frontend build

```bash
cd web/app
npm run build
```

Result:

- passed

### Direct DeepSeek connectivity test

Command:

```bash
API_KEY=$(awk -F= '/^DEEPSEEK(_API_KEY)?=/{print $2}' .api_key | head -n1)
curl -sS https://api.deepseek.com/chat/completions \
  -H "Authorization: Bearer $API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"model":"deepseek-chat","messages":[{"role":"system","content":"You are a terse assistant."},{"role":"user","content":"Reply with exactly: deepseek-ok"}],"stream":false,"max_tokens":32,"temperature":0}'
```

Extracted result:

```json
{
  "id": "b87cf724-f3de-431d-9a6f-dc98750602a5",
  "model": "deepseek-chat",
  "content": "deepseek-ok",
  "finish_reason": "stop"
}
```

Conclusion:

- key is valid
- outbound network connectivity is valid
- `deepseek-chat` responds successfully

### Image rebuild with runtime secret injection

Commands:

```bash
export DEEPSEEK_API_KEY=$(awk -F= '/^DEEPSEEK(_API_KEY)?=/{print $2}' .api_key | head -n1)
docker compose -f deployments/docker-compose.yml build server frontend
docker compose -f deployments/docker-compose.yml up -d server frontend
```

Result:

- server and frontend images rebuilt successfully
- updated containers started successfully

### Secret hygiene verification

Command:

```bash
CID=$(docker create code-scalpel-server:latest)
docker export "$CID" | tar -t | rg -n '(^|/)\.api_key$'
docker rm "$CID"
```

Result:

- no `.api_key` file found in the built server image

### Server and Studio availability

Commands:

```bash
curl -sS http://localhost:8080/health
curl -sS -o /tmp/studio_deepseek.html -w '%{http_code}\n' http://localhost:3000/projects/38bbdaeb-491f-4292-9933-813566959cf0/studio
docker compose -f deployments/docker-compose.yml ps
```

Result:

- API health endpoint returned healthy
- Studio route returned `200`
- `server`, `frontend`, `postgres`, `neo4j`, and `minio` were up

## End-to-end generation verification

### DeepSeek-backed run creation

Created run without explicitly sending `model_provider` or `model_name`:

- run id: `5cf44500-9fae-4707-b771-3f9075d38051`
- project id: `38bbdaeb-491f-4292-9933-813566959cf0`
- template id: `1c5f6d6e-92f0-4331-87e0-a2d476eac0f8`
- template version id: `34502d1a-b6b9-4f27-9443-282339740368`

Initial create response:

```json
{
  "id": "5cf44500-9fae-4707-b771-3f9075d38051",
  "status": "pending",
  "model_provider": "deepseek",
  "model_name": "deepseek-chat"
}
```

This proves create-time default resolution worked.

### Run lifecycle

Polling result:

- run advanced from `pending` to `running`
- poll 9 reached `success`

Terminal response:

```json
{
  "id": "5cf44500-9fae-4707-b771-3f9075d38051",
  "status": "success",
  "model_provider": "deepseek",
  "model_name": "deepseek-chat",
  "completed_at": "2026-03-11T05:34:59Z",
  "error_message": null
}
```

### Artifact persistence

Latest artifact returned:

```json
{
  "artifact_id": "80895ab2-d7a3-4f62-a0aa-e1b79ad80304",
  "engine": "deepseek",
  "provider": "deepseek",
  "model": "deepseek-chat",
  "title": "go-master-cli-e2e-20260310-111602 - 再次验证 DeepSeek 已成为默认 provider 且 artifact engine 持久化正确"
}
```

### Artifact content evidence

Artifact content endpoint returned inline markdown. Preview excerpt:

```json
{
  "artifact_id": "80895ab2-d7a3-4f62-a0aa-e1b79ad80304",
  "storage": "inline",
  "content_preview": "# go-master-cli-e2e-20260310-111602\n\n## 摘要\n本分析基于对 Go 主分支代码库..."
}
```

Observations:

- content is non-empty markdown
- content is model-written Chinese analysis text rather than deterministic fallback boilerplate
- artifact metadata correctly records `deepseek` / `deepseek-chat`

## Verification conclusion

- DeepSeek integration is working
- the current generation path now defaults to DeepSeek when credentials are configured
- docker deployment can inject the key safely at runtime
- `.api_key` is not baked into the server image

## Remaining verification gaps

- no browser automation was used to verify hydrated Studio rendering
- no forced negative case was executed for explicit DeepSeek failure behavior
- no load or concurrency stress test was performed against multiple simultaneous DeepSeek runs
