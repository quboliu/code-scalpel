# TODO-023 后端验证记录

## 自动化验证

- `go test ./pkg/api/auth ./pkg/api/middleware ./pkg/api`：通过。
- `go test ./internal/migrate ./pkg/api/...`：通过，覆盖 migration registry 与完整 API 子树。
- `go test ./...`：失败，失败点为既有测试库 schema 缺 `projects.latest_successful_run_id`：
  - `internal/bootstrap`
  - `pkg/artifact`
  - `pkg/hooks`
  该失败与本次 `auth_sessions` session Module 无关；本次触达的 API 与 migration 子树已通过。

## 部署验证

- `docker compose -f deployments/docker-compose.yml build server`：构建通过。
- `docker compose -f deployments/docker-compose.yml up -d server`：`codescalpel-server` 重建并启动。
- `docker inspect codescalpel-server --format '{{.State.Status}} {{.State.Health.Status}}'`：最终 `running healthy`。
- `docker logs --since=2m codescalpel-server | rg '0131|auth_sessions|migrate'`：确认 `0131_auth_sessions` 已应用。
- `docker exec codescalpel-postgres psql ... "select to_regclass('public.auth_sessions') is not null"`：返回 `t`。

## 真实链路验证

经 `http://127.0.0.1:8000` edge 验证：

- 登录返回 200，BFF JSON 不回显 bearer token。
- `GET /api/cs/auth/sessions` 返回 200，并包含 `current=true` 的 active session。
- 无 `X-CSRF-Token` 的 `POST /api/auth/refresh` 返回 403。
- 带 CSRF 的 `POST /api/auth/refresh` 返回 200，并轮换 session cookie。
- refresh 后旧 session 调 `GET /api/cs/auth/sessions` 返回 401。
- 新 session 调 `GET /api/cs/auth/sessions` 返回 200。
- `POST /api/auth/logout-all` 返回 200。
- logout-all 后原 session 调 `GET /api/cs/auth/sessions` 返回 401。
