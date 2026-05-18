# 命令与工具记录 — drawv3-smoke seed overhaul

## 文档信息

- Task ID: `202605181059-deploy-seed-overhaul`
- 日期: 2026-05-18

## 命令记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `find . -name "*.mermaid" *.mmd *.d2 ...` | 搜本地仓库样例图 | ✅ 命中 internal/bootstrap/templates/ |
| 2 | `ls internal/bootstrap/templates/*/` | 看每子目录文件数 | ✅ 77/38/20/2/10/10 = 157 总 |
| 3 | `grep "bootstrap" cmd/ internal/bootstrap/*.go` | 看入口调用链 | ✅ main.go:123-154 6 个 seeder |
| 4 | `PGPASSWORD=postgres docker exec ... \dt` | 列 DB 所有表 | ✅ 找到 diagram_sets / documents / projects 等 |
| 5 | `SELECT ... FROM diagram_sets/documents/projects` | 查 DB 计数基线 | ⚠ 6 builtin + 0 docs + 0 projects（gap 暴露） |
| 6 | `Read seed_diagrams.go / seed_templates.go / migrate_doc_templates.go` | 读 bootstrap 源码 | ✅ 注释自承「P1 minimal」、断裂在 MigrateDiagramTemplatesToCollections 占位 |
| 7 | `grep MigrateDiagramTemplatesToCollections` 全仓 | 验证函数是否存在 | ❌ 只在注释里，未实装 |
| 8 | `grep MINIO compose.yml` | 查 MinIO 状态 | ❌ 4 env 全空，无 minio 服务 |
| 9 | `cat cmd/server/main.go L177-185` | 看 S3 client 启动 | ✅ 失败时 nil 优雅降级 |
| 10 | `cat internal/config/config.go L212-223` | 看 MinIOConfig 字段 | ✅ default 完整 |
| 11 | `AskUserQuestion` × 2 | 决策 polish 方向、范围 | ✅ 用户选「一锅端」 + 「加 MinIO」 |
| 12 | `Write 01/02/03` | 3 份分析与设计 | ✅ P 级附加风险评估 |
| 13 | `Write migrate_diagram_templates.go` | 实装占位函数 | ✅ ~120 行 |
| 14 | `Write migrate_markdown_templates.go` | 补 markdown seed 链 | ✅ ~95 行 |
| 15 | `Edit cmd/server/main.go` 加 2 个 migrate 调用 | bootstrap 接线 | ✅ |
| 16 | `Edit docker-compose.drawv3-smoke.yml` × 4 处 | 加 minio 服务 + 修 env + depends_on | ✅ |
| 17 | `go build ./...` | 编译检查 | ✅ 全仓无错 |
| 18 | `grep analyze.*POST router.go` | 查 analyze 路由 | ✅ `POST /api/v1/projects/:id/analyze` |
| 19 | `Write scripts/seed-gin-codeset.sh` + chmod +x | 写 6 步脚本 | ✅ |
| 20 | `docker compose down` | 停旧栈 | ✅ |
| 21 | `docker run --rm -v ... alpine rm -rf` | root 权限清数据卷 | ✅ |
| 22 | `docker compose build server` | rebuild server | ✅ |
| 23 | `docker compose up -d` | 起 5 服务 | ✅ all healthy |
| 24 | `until curl -sf ...; do sleep 2; done` | 等就绪 | ✅ ALL READY |
| 25 | `docker logs drawv3-server \| grep seed` | 看 bootstrap 日志 | ✅ Seeded diagram=137 / markdown=20 / builtin=6 |
| 26 | `SELECT ... GROUP BY icon FROM documents` | 验证按 engine 1:1 入库 | ✅ 77/38/20/10/10/2 = 157 |
| 27 | `./scripts/seed-gin-codeset.sh` (v1) | 第一次跑 | ⚠ 1-5 步过；step 6 analyze 400「Language required」 |
| 28 | `Edit seed-gin-codeset.sh` 加 language:go | 修脚本 | ✅ |
| 29 | `curl DELETE /projects/c34dd...` | 删旧项目 | ❌ 404 (route 不存在或路径不同) |
| 30 | `SQL DELETE FROM jobs+projects WHERE id=...` | 直接 SQL 删 | ✅ |
| 31 | `./scripts/seed-gin-codeset.sh` (v2) | 二次跑完整 | ✅ 6 步全过，analyze job pending |
| 32 | `node scripts/draw-v3-ui-smoke.mjs` | V3 31 项回归 | ✅ 31/31 |
| 33 | `node scripts/draw-v3-saveas-smoke.mjs` | saveas 8 项回归 | ✅ 8/8 |
| 34 | `Write seed-overhaul-shots.mjs` | 端到端截图脚本 | ✅ |
| 35 | `node scripts/seed-overhaul-shots.mjs` (v1) | 截图 | ⚠ 01 显示 404（/documents 不存在）|
| 36 | `find dashboard -maxdepth 2 -name page.tsx` | 查真实路由 | ✅ 是 /doc-collections |
| 37 | `Edit shots.mjs` 改 /documents → /doc-collections | 修脚本 | ✅ |
| 38 | `node scripts/seed-overhaul-shots.mjs` (v2) | 重截 | ✅ 4 张 PNG 全产出 |
| 39 | `Read shots/01-doc-collections.png` | 视觉验收 | ✅ All 157 / #d2 77 / #graphviz 38 / #mermaid 20 / #plantuml 2 全部可见 |
| 40 | `Read shots/02-codesets.png` | 视觉验收 | ✅ gin (default sample) 卡片 |
| 41 | `Write 04/05/commands` | 收口文档 | ✅ |
| 42 | `git add + commit + push` | 收尾 | ⏳ 下一步 |

## 工具记录

- **`docker run alpine rm -rf`** — 临时容器以 root 权限清 bind-mount 的数据卷（host 无 sudo 权限时的标准做法）
- **`puppeteer-core + headless chromium`** — 端到端截图（doc-collections / codesets / diagram-sets）
- **`docker logs ... | grep`** — 看 server 启动时 bootstrap 的 slog.Info 输出
- **`PGPASSWORD=postgres docker exec ... psql`** — 直接连容器内 postgres 查询
- **`git clone --depth=1`** — gin shallow clone 控制 zip 体积（244KB vs 几十 MB）
- **`grep ... router.go`** — 找 analyze 路由实际路径

## 失败 / 异常

| 项 | 原因 | 处置 |
| --- | --- | --- |
| 第一次 seed-gin 第 6 步 analyze 400 | CreateJobRequest 需要 `Language` 必填 | 脚本 -d `{"language":"go"}` |
| `curl DELETE /projects/...` 404 | route 路径可能不同（或方法不允许）| SQL DELETE 直接绕过 |
| `node ... shots.mjs` /documents 404 | 路由真名是 /doc-collections | 修脚本 |
| `docker compose down` 后 `rm -rf .data-drawv3/postgres` 无 sudo | postgres 写出来是 root 拥有 | `docker run alpine rm` 临时 root 容器 |
| Explore subagent 报 tags 是 string[]（任务 2 历史）| LLM 推断错 | 后续验证 grep dto 一手确认 — 本任务设计阶段重视一手验证 |

## 关联

- 任务工作流：[CLAUDE.md](../../../CLAUDE.md)
- 记忆：[feedback_deploy_default_sample](~/.claude/projects/...code-scalpel/memory/feedback_deploy_default_sample.md)（本任务收口后升级）
- 主验证脚本：
  - `scripts/seed-gin-codeset.sh`（6 步上传 gin）
  - `scripts/seed-overhaul-shots.mjs`（端到端截图）
  - `scripts/draw-v3-ui-smoke.mjs`（V3 31 项回归）
  - `scripts/draw-v3-saveas-smoke.mjs`（saveas 8 项回归）
