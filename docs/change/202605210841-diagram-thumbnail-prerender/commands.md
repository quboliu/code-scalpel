# 命令与工具记录

## 文档信息

- Task ID: 202605210841-diagram-thumbnail-prerender
- 日期: 2026-05-21

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `find web/app/src -path '*diagram*'` / `grep` | 定位 diagram-sets 前后端代码 | ✅ |
| 2 | `docker exec postgres psql ... group by engine` | 核查引擎分布 | ✅ d2 78/graphviz 39/mermaid 21/plantuml 3 |
| 3 | `git ls-files docker/` | 核查 d2-renderer 构建源码是否在仓库 | ✅ 不在（count 0） |
| 4 | `curl POST localhost:3003/render` | 探测现有 d2-renderer 接口 | ✅ 返回 SVG |
| 5 | `agy/gemini/opencode -p "<评审提示词>"` | 方案三方评审 | agy 失败（需登录），gemini/opencode 完成 |
| 6 | `go get github.com/goccy/go-graphviz@v0.2.10` | 引入 graphviz 渲染依赖 | ✅ |
| 7 | `go doc github.com/goccy/go-graphviz` | 确认 go-graphviz API | ✅ |
| 8 | `go build ./...` | 后端编译 | ✅ 通过 |
| 9 | `go mod tidy` | 整理依赖 | ✅ |
| 10 | `go vet ./pkg/diagramsets/... ./pkg/api/diagramset/...` | 静态检查 | ✅ 通过 |
| 11 | `go test ./pkg/diagramsets/ -run 'Thumbnail\|Render\|Sanitize'` | 渲染器单测 | ✅ 9/9 通过 |
| 12 | `tsc --noEmit`（web/app） | 前端类型检查 | ✅ 改动文件无错（存量 __tests__ 报错无关） |
| 13 | `docker pull minlag/mermaid-cli:latest` | 拉取 mermaid 基础镜像 | ✅ 含 arm64 |
| 14 | `docker image inspect minlag/mermaid-cli` | 探明镜像 user/路径/chromium | ✅ |
| 15 | `docker compose build mermaid-renderer` | 构建 mermaid 渲染镜像 | ✅ Built |
| 16 | `docker run + curl /render` | 独立验证 mermaid-renderer | ✅ 渲染出合法 SVG |
| 17 | `docker compose build server frontend` | 构建 server/frontend 镜像 | ✅ Built |
| 18 | `docker compose up -d server frontend mermaid-renderer` | 部署 | ✅ |
| 19 | `psql information_schema.columns` | 核查 thumbnail_status 列迁移 | ✅ 已创建、默认 pending |
| 20 | `psql group by engine,thumbnail_status` | 核查回填进度 | ✅ 131 ready / 12 failed |
| 21 | `curl /api/v1/diagrams/:id/thumbnail` | 验证缩略图代理端点 | ✅ 200+SVG+缓存头+304 |
| 22 | `curl POST /api/v1/auth/login` + `GET /diagrams` | 验证列表 DTO 缩略图 URL | ✅ 131 条带 URL |
| 23 | `docker logs codescalpel-server \| grep thumbnail` | 核查 reconciler 与有界重试 | ✅ 观测到 giving up 后落 failed |

## 工具记录

- Go 工具链：`go build` / `go vet` / `go test` / `go mod tidy` / `go doc`
- TypeScript 编译器 `tsc`
- Docker / docker compose（构建、部署、镜像探查）
- PostgreSQL `psql`（迁移与回填核查）
- `agy` / `gemini` / `opencode`（方案三方评审）
- `goccy/go-graphviz`（新增 Go 依赖，graphviz 进程内渲染）

## 调试纪律说明

按 CLAUDE.md「靠证据不靠猜测」：部署后用 server 日志 + 数据库行数核查
reconciler 实际渲染进度；发现 d2 行无限重试后，先取一手日志（attempt 计数
每 10s 递增）+ 用真实坏源码探测 d2-renderer（确认其把编译错误包装成 500），
再据此实现有界重试，最后实测 attempt 1→5 后落 `failed`、`pending` 归零确认
根治，而非仅凭代码推演。
