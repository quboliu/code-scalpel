# 命令与工具记录

## 说明

该文档用于记录本阶段执行命令。执行中新增命令后继续补充。

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `mkdir -p agentic/tasks/202605300600-workbench-doc-prd-full` | 新建任务目录 | 成功 |
| 2 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend` | 在独立环境编译后端与前端镜像（避免主栈镜像干扰） | 成功（未报错） |
| 3 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d postgres minio server frontend` | 启动独立 smoke 环境（server/frontend/minio/postgres） | 成功 |
| 4 | `curl -sS http://127.0.0.1:8280/health` | 健康检查 | 返回 `{"service":"code-scalpel-api","status":"healthy"}` |
| 5 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 scripts/doccreation-drafts-smoke.sh` | API 及工作台交互冒烟（auto/recover/fork/plan_json） | 通过（20/20） |
| 6 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | 前端类型检查 | 通过 |
| 7 | `cd web/app && npm run -s lint` | 前端 lint | 未执行（进入 Next.js 首次向导交互） |
| 8 | `go test ./pkg/api/doccreation` | 后端包级单测 | 环境未安装 `go`，无法执行 |
| 9 | `docker exec drawv3-server go test ./pkg/api/doccreation` | 容器内补测 | 容器内未安装 `go` |
