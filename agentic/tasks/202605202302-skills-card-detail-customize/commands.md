# 命令与工具记录

## 文档信息

- Task ID: 202605202302-skills-card-detail-customize
- 日期: 2026-05-20

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git log/status` | 核对仓库状态 | ✅ HEAD=origin/main=452a0c4 |
| 2 | Explore agent ×2 | 摸排前端 `/skills` 页面与后端 skills 模型/API | ✅ 完成 |
| 3 | `grep -rn 'func.*CopySkill\|UpdateSkill...'` | 定位 skill engine 方法 | ✅ 命中 session/engine/handler |
| 4 | `grep TableName internal/models` | 确认 project 表名为 `projects` | ✅ |
| 5 | `grep skill pkg/api/router.go` / `sed handler.go` | 确认 skill 路由注册 | ✅ |
| 6 | `grep -rn 'CopySkill' --include='*.go'` | 全量核对 CopySkill 调用方 | ✅ 仅 session/engine/handler 三处 |
| 7 | `go build ./...` | 后端编译检查 | ✅ 通过 |
| 8 | `go vet ./internal/models/... ./pkg/agent/... ./pkg/api/agent/...` | 后端静态检查 | ✅ 通过 |
| 9 | `node_modules/.bin/tsc --noEmit` | 前端类型检查 | ✅ 本次改动文件无错（另有 5 个预存的 `src/__tests__` 无关错误） |
| 10 | `docker compose -f deployments/docker-compose.yml build server worker frontend` | 重建镜像 | ✅ 通过（见 04-verification.md） |
| 11 | `docker compose ... up -d server worker frontend ...` | 部署新镜像 | ✅ 完成 |
| 12 | `curl` 冒烟 `/skills`、`GET /agent/skills`、`/health` | 部署后冒烟 | ✅ 见 04-verification.md |

## 工具记录

- TypeScript 编译器 `tsc`（前端类型检查）
- Go 工具链 `go build` / `go vet`
- Docker / docker compose（镜像构建与部署）
- Explore agent（现状摸排）

## 失败命令记录

- `cd web/app && ...`：因 Bash 工作目录已切换导致一次相对路径 `cd` 失败，改用绝对
  路径重试成功。无功能影响。
