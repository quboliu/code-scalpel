# 命令与工具记录

## 文档信息

- Task ID: 202605182307-merge-templates-into-diagramsets
- 日期: 2026-05-18 ~ 2026-05-19（跨日工程）

## 命令记录

### 阶段 0: 起步

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | 取 task-id 前缀 | ✅ `202605182307` |
| 2 | `mkdir -p docs/change/202605182307-merge-templates-into-diagramsets` | 任务目录 | ✅ |

### M1 — DB schema + 关联表 + seed v1 backfill

| 序号 | 命令/工具 | 执行结果 |
| --- | --- | --- |
| 3 | Edit `internal/models/diagram_set.go`（扩 6 字段 + Versions 关联） | ✅ |
| 4 | Write `internal/models/diagram_set_version.go` | ✅ |
| 5 | Write `internal/models/diagram_set_extraction.go` | ✅ |
| 6 | Write `internal/models/codeset_diagram_set.go` | ✅ |
| 7 | Edit `cmd/server/main.go`（AutoMigrate + 调用 backfill） | ✅ |
| 8 | Write `internal/bootstrap/ensure_diagram_set_versions.go` | ✅ |
| 9 | `go build ./...` | ✅ 编译通过 |
| 10 | `docker compose build server` | ✅ 镜像产出 |
| 11 | `docker compose up -d server` | ✅ |
| 12 | 等 `Backfilled diagram_set_versions v1` 日志 + 数据库查 | ✅ 143 行 |
| 13 | `\d diagram_sets / diagram_set_versions / diagram_set_extractions / codeset_diagram_sets` | ✅ 全部 schema 正确 |
| 14 | `docker restart codescalpel-server` 二次启动验证幂等 | ✅ 计数完全保持 |
| 15 | `git commit M1` | ✅ `be2fb54` |
| 16 | `git push` | ✅ |

### M2 — 后端 versions + workspace binding

| 序号 | 命令/工具 | 执行结果 |
| --- | --- | --- |
| 17 | Write `pkg/api/diagramset/versions_dto.go` | ✅ |
| 18 | Write `pkg/api/diagramset/versions_service.go` | ✅ |
| 19 | Write `pkg/api/diagramset/versions_handler.go` | ✅ |
| 20 | Write `pkg/api/workspace/diagram_set_bindings.go` | ✅ |
| 21 | Edit `pkg/api/diagramset/handler.go`（接版本路由） | ✅ |
| 22 | Edit `pkg/api/workspace/handler.go`（接绑定路由） | ✅ |
| 23 | `go build ./...` | ✅ |
| 24 | `docker compose build server` | ✅ |
| 25 | `docker compose up -d server` | ✅ |
| 26 | 10 项 API 验收 curl 全跑 | ✅ A-J 全过 |
| 27 | psql 清理 M2 测试残留 v2 数据 | ✅ |
| 28 | `git commit M2` | ✅ `db5f4f5` |

### M4 — 前端全屏详情页

| 序号 | 命令/工具 | 执行结果 |
| --- | --- | --- |
| 29 | Edit `web/app/src/lib/api.ts`（加 diagramSets + workspace 命名空间 + 3 类型） | ✅ |
| 30 | Write `web/app/src/app/(dashboard)/diagram-sets/[id]/page.tsx` | ✅ |
| 31 | Edit `DiagramDetailDrawer.tsx`（加打开完整编辑器跳转） | ✅ |
| 32 | Edit `diagram-sets/page.tsx`（加新建空白图按钮） | ✅ |
| 33 | `docker compose build frontend` | ✅ |
| 34 | `docker compose up -d frontend` | ✅ |
| 35 | curl SSR 验证 `/diagram-sets/[id]` 200 + chunk 出现 | ✅ |
| 36 | `git commit M4` | ✅ `e96d49d` |

### M5 — navbar + redirect

| 序号 | 命令/工具 | 执行结果 |
| --- | --- | --- |
| 37 | Edit `top-navbar.tsx`（`/graph-templates` → `/diagram-sets`） | ✅ |
| 38 | Write `graph-templates/page.tsx`（server redirect） | ✅ |
| 39 | Write `graph-templates/[templateId]/page.tsx`（server redirect） | ✅ |
| 40 | 第一次 build 时 frontend 走了 cache，redirect 没编入 | ❌ false success |
| 41 | `docker compose build --no-cache frontend` 强制重建 | ✅ |
| 42 | curl 验证 HTML 含 `NEXT_REDIRECT;replace;/diagram-sets;307;` | ✅ |
| 43 | `git commit M5` | ✅ `50e3e0d` |

### M6 — Deprecation header

| 序号 | 命令/工具 | 执行结果 |
| --- | --- | --- |
| 44 | Write `pkg/api/middleware/deprecation.go` | ✅ |
| 45 | Edit `pkg/api/template/handler.go`（挂 dep） | ✅ |
| 46 | Edit `pkg/api/extraction/handler.go`（挂 dep） | ✅ |
| 47 | Edit `pkg/api/doclink/handler.go`（挂 dep） | ✅ |
| 48 | Edit `pkg/api/workspace/handler.go`（仅 `/templates` 子树挂 dep） | ✅ |
| 49 | `go build ./...` | ✅ |
| 50 | `docker compose build server` 第一次 docker hub EOF 失败 | ❌ 网络抖动 |
| 51 | `docker compose build server` 重试 | ✅ |
| 52 | `docker compose up -d --force-recreate server` | ✅ |
| 53 | curl `/templates` 看响应头 + warn 日志 | ✅ Deprecation/Sunset/Link 三件套到位 |
| 54 | curl `/diagrams` 响应头干净 | ✅ |
| 55 | `git commit M6` | ✅ `fe1c202` |
| 56 | `git push origin main` | ✅ M2-M6 共 4 commit |

### 收口

| 序号 | 命令/工具 | 执行结果 |
| --- | --- | --- |
| 57 | Write 04-verification.md / 05-delivery.md / commands.md | ✅ |
| 58 | `git commit` 04/05/commands | 待执行 |
| 59 | `git push` | 待执行 |

## 失败与教训

1. **frontend 第一次 build 时 cache 命中，M5 redirect 没编入** → 必须 `--no-cache` 强制重建。
   教训：改动涉及 page-level redirect 时，文件 mtime 可能没变化（如果只改内容），cache 检测可能误判。
   未来推荐：每次涉及 page.tsx 整页替换时都加 `--no-cache`。
2. **docker hub registry EOF** → 偶发网络抖动；重试一次即过。教训：build log 必须明确 grep "EOF" 信号。
3. **gin 不自动支持 HEAD method** → 用 `curl -I` 试 API 端点时全返 404，误导诊断。教训：API 验证一律用 GET，
   或 server 端显式注册 HEAD route（成本高，仅在需要 caching 验证时考虑）。
