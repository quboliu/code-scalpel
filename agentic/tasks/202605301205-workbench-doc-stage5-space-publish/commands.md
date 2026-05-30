# commands

任务：`202605301205-workbench-doc-stage5-space-publish`

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `apply_patch` | 接入 Workbench Doc 发布面板，新增 `PublishDraftInput`、`PublishToSpacePanel` 与默认发布路径。 | 成功 |
| 2 | `/usr/local/go/bin/gofmt -w pkg/api/space/service.go pkg/api/doccreation/service.go pkg/api/doccreation/dto.go pkg/api/doccreation/handler.go pkg/api/doccreation/service_test.go pkg/api/router.go && /usr/local/go/bin/go test ./pkg/api/doccreation ./pkg/api/space` | 格式化后端改动并执行相关 Go 包测试。 | 通过 |
| 3 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | 验证前端类型。 | 通过 |
| 4 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend && docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend && ... curl http://127.0.0.1:18080/health ... http://127.0.0.1:13000` | 重建 smoke server/frontend，并用旧端口做健康检查。 | 构建与启动成功；健康检查因端口沿用旧值卡住，后续终止该验证命令 |
| 5 | `ps -ef | rg 'curl -s -o /dev/null -w|docker compose -p drawv3-smoke|health timeout'` | 定位卡住的错误端口 health-loop 进程。 | 找到旧端口 health-loop 与 curl 进程 |
| 6 | `kill 3204697 3210018 3210019` | 终止卡住的错误端口 health-loop。 | 主进程终止；部分子进程已自行退出 |
| 7 | `for i in {1..30}; do api=$(curl --max-time 3 ... 18080/health); web=$(curl --max-time 3 ... 13000); ... done` | 使用超时参数重试旧端口健康检查。 | 仍未通过，确认需检查实际端口 |
| 8 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml ps` | 查看 smoke stack 实际端口映射。 | 确认 API `8280`、Web `3200` |
| 9 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml logs --tail=120 server frontend` | 查看 server/frontend 启动日志。 | 两个服务均正常运行 |
| 10 | `kill 3218000 3222746 3222747` | 终止第二个旧端口 health-loop。 | 主进程终止；部分子进程已自行退出 |
| 11 | `for i in {1..20}; do api=$(curl --max-time 3 ... 8280/health); web=$(curl --max-time 3 ... 3200); ... done` | 使用实际端口做健康检查。 | 通过，`health api=200 web=200` |
| 12 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 bash scripts/doccreation-drafts-smoke.sh` | 执行 Doc Creation API 回归。 | 通过，`pass=24 fail=0 total=24` |
| 13 | `WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-smoke.mjs` | 执行 Workbench Doc 浏览器回归。 | 通过 |
| 14 | `apply_patch` | 新增 `scripts/workbench-doc-publish-smoke.mjs` 专项发布 smoke。 | 成功 |
| 15 | `node --check scripts/workbench-doc-publish-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-publish-smoke.mjs` | 语法检查并首次执行发布专项 smoke。 | 失败：project API 拒绝 `language=markdown` |
| 16 | `apply_patch` | 移除发布 smoke 中非必要 `language` 字段。 | 成功 |
| 17 | `node --check scripts/workbench-doc-publish-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-publish-smoke.mjs` | 第二次执行发布专项 smoke。 | 失败：空字符串 `document_template_version_id` 不符合 UUID binding |
| 18 | `apply_patch` | 移除发布 smoke 中非必要 `document_template_version_id` 字段。 | 成功 |
| 19 | `node --check scripts/workbench-doc-publish-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-publish-smoke.mjs` | 最终执行发布专项 smoke。 | 通过，`pass=21 fail=0 total=21` |
