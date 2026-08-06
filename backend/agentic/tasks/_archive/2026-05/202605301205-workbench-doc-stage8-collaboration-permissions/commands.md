# commands

任务：`202605301205-workbench-doc-stage8-collaboration-permissions`

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id。 | 输出 `202605301205` |
| 2 | `rg -n "document_collaborators|Collaborator|findOwnedDocument|..." ...` | 搜索现有 collaborator model 与 doccreation owner-only 路径。 | 命令因 `pkg/api/user` 不存在返回 2，但输出足够确认现状；后续不依赖该路径 |
| 3 | `cat > agentic/tasks/202605301205-workbench-doc-stage8-collaboration-permissions/...` | 创建 P 级需求、现状、设计、命令文档。 | 成功 |
| 1 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/dto.go pkg/api/doccreation/handler.go pkg/api/doccreation/service_test.go web/app/src/app/\(dashboard\)/workbench/doc/page.tsx web/app/src/lib/api.ts && /usr/local/go/bin/go test ./pkg/api/doccreation` | 格式化并运行 doccreation 单测 | 失败：误把 TS/TSX 文件传给 `gofmt`，返回 `illegal rune literal` / `expected package`。 |
| 2 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/dto.go pkg/api/doccreation/handler.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation` | 格式化 Go 文件并运行 doccreation 单测 | 首次失败：测试内 `users` 临时表缺少 `deleted_at`，与 `models.User` soft delete 查询不匹配。 |
| 3 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation` | 修正测试 schema 后重跑 doccreation 单测 | 通过。 |
| 4 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | 前端类型检查 | 通过。 |
| 5 | `node --check scripts/workbench-doc-collab-smoke.mjs` | 协作者冒烟脚本语法检查 | 通过。 |
| 6 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend && docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend && ... health loop ...` | 构建并启动 smoke stack，检查 API 与前端健康状态 | 通过，API `200`，前端 `200`。 |
| 7 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 bash scripts/doccreation-drafts-smoke.sh && WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-publish-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-draw-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-preset-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-collab-smoke.mjs` | 完整 Workbench Doc 回归冒烟 | 基础 API 24/24、浏览器冒烟通过、发布 21/21、Draw 14/14、preset 12/12；collab 首次因公开 auth 连续注册触发 `429 Rate limit exceeded` 失败。 |
| 8 | `rg -n "Rate limit exceeded|rate limit|RateLimit|register" ... && sed -n '1,220p' scripts/workbench-doc-collab-smoke.mjs` | 排查 collab 冒烟失败原因 | 确认为公开 auth 限流 `0.5 rps / burst 5`，脚本连续注册 3 个用户容易在完整套件后触发 429。 |
| 9 | `apply_patch` | 给 `scripts/workbench-doc-collab-smoke.mjs` 注册流程增加 429 退避重试 | 通过。 |
| 10 | `node --check scripts/workbench-doc-collab-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-collab-smoke.mjs` | 语法检查并重跑 Stage 8 协作者权限专项冒烟 | 通过，`pass=11 fail=0 total=11`。 |
