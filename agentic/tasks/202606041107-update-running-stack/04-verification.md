# 04 部署与验证

- Task ID: 202606041107-update-running-stack
- 日期: 2026-06-04

## 1. 构建与部署

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 首次定向 build | `docker compose -f deployments/docker-compose.yml build server frontend` | 失败 | frontend `next build` 在 `node:18-alpine` 下找不到 arm64 musl SWC；server build 被取消 |
| Next 依赖声明对齐 | `npm install next@14.2.35 --package-lock-only` | 通过 | `package.json` 与 lock 中 next range 对齐到实际锁定版本 |
| 二次定向 build | `docker compose -f deployments/docker-compose.yml build server frontend` | 通过 | server 与 frontend 镜像均 built |
| recreate 现有服务 | `docker compose -f deployments/docker-compose.yml up -d --no-deps server frontend` | 通过 | 只 recreate `codescalpel-server` 与 `codescalpel-frontend` |

## 2. 容器与端口验证

| 验证项 | 实际结果 | 是否通过 |
| --- | --- | --- |
| compose project | `docker compose ls` 仅显示 `deployments running(21)`，配置文件为 `deployments/docker-compose.yml` | 是 |
| frontend 容器 | `codescalpel-frontend` 使用 `code-scalpel:latest`，端口 `3000->3000`，创建时间 `2026-06-04T15:26:08Z` | 是 |
| server 容器 | `codescalpel-server` 使用 `code-scalpel-server:latest`，端口 `8080->8080`，创建时间 `2026-06-04T15:26:07Z`，health `healthy` | 是 |
| 重复前端 | 未发现 3002 前端 dev server；3003 是现有 D2 renderer 映射到容器内 3002 | 是 |
| HTTP 3000 | `curl -I http://localhost:3000/` 返回 200 | 是 |

## 3. 功能验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Cody 3000 浏览器冒烟 | `CS_BASE_URL=http://localhost:3000 ... node agentic/tasks/202606041025-cody-composer-actions/cody-frontend-verify.cjs` | 通过，`CONSOLE_ERRORS: 0` |
| 前端单测 | `npm test` | 通过，16 个 test files、103 个 tests |
| 前端类型检查 | `npx tsc --noEmit` | 通过 |
| Go agent 单测 | `go test ./pkg/agent` | 通过 |

## 4. 日志观察

- `codescalpel-frontend` 日志显示 Next 14.2.35 ready。
- `codescalpel-server` 日志显示 Puppeteer 验证期间 `/api/v1/agent/skills`、`/api/v1/projects`、`/api/v1/diagrams`、`/api/v1/advisor/conversations` 等请求返回 200。
- server 容器健康检查访问 `/health` 返回 200。

## 5. Docker 资源

- 执行 `docker builder prune -f --filter 'until=24h'`，结果 `Total: 0B`，未删除 volume。
- `docker builder du` 仍显示 build cache 可回收，但为避免影响当前构建缓存，本次不做更激进清理。

## 6. 结论

现有 `deployments` project 已更新到最新代码。没有新增 compose project，没有新开前端端口；当前对外前端仍是 `http://localhost:3000`。
