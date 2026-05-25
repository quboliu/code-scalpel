# 命令与工具记录

## 文档信息

- Task ID: 202605192312-retire-templates-backend
- 日期: 2026-05-19

## 命令记录

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `ls pkg/api / internal/models` + `psql COUNT` | 摸底包、模型、5 表行数 | ✅ 5 表均 0 行 |
| 2 | `grep pkg/api/{template,extraction,doclink}` 引用 | 确认仅 router.go 引用 | ✅ |
| 3 | `grep models.{Template,...}` 全库引用图 | 逐模型定位引用方 | ✅ workspace 仍用旧模型 |
| 4 | `psql pg_constraint` 查外键 | 定位 DROP 依赖 + diagram_sets 外键 | ⚠️ 发现 `fk_diagram_sets_category → template_categories` |
| 5 | `grep migrate_*templates*.go 数据源` | 区分一次性迁移 vs 活种子 | ✅ diagram/markdown 是活种子 |
| 6 | `grep ReadDocFrameworkFile / ensureDefaultCollectionForMigration` | 查 bootstrap 跨文件依赖 | ✅ 辅助函数被活代码复用 |
| 7 | `grep api.templates 前端引用` | 确认前端唯一引用是孤儿组件 | ✅ |
| 8 | `rm -rf pkg/api/{template,extraction,doclink}` | 删后端包 | ✅ |
| 9 | `rm internal/models/{5 模型}.go` | 删模型 | ✅ |
| 10 | Edit `migrate_markdown_templates.go` | 迁入 2 个被复用的辅助函数 | ✅ |
| 11 | `rm internal/bootstrap/migrate_doc_templates.go` | 删一次性迁移 | ✅ |
| 12 | Write `seed_templates.go` | 裁剪为 markdown embed + Registry + ReadDocFrameworkFile | ✅ |
| 13 | Edit `pkg/api/router.go` ×6 | 删 template/extraction/doclink 接线 | ✅ |
| 14 | Write `workspace/{service,handler}.go` | 重写为纯 diagram-set 绑定 | ✅ |
| 15 | Edit `cmd/server/main.go` ×5 | AutoMigrate 删 5 模型 + 删旧 bootstrap 调用 + 加 DROP 调用 | ✅ |
| 16 | Write `internal/bootstrap/drop_template_tables.go` | idempotent DROP 5 表迁移 | ✅ |
| 17 | `go build ./...` | 后端编译验证 | ✅ 通过 |
| 18 | `go test ./pkg/api/workspace/... ./internal/bootstrap/...` | 包测试 | ✅ |
| 19 | Edit `web/app/src/lib/api.ts` ×7 | 删 templates/extractions/doclinks 命名空间 + workspace 旧绑定 + 10 个死类型 | ✅ |
| 20 | `rm components/templates/template-list.tsx` | 删孤儿组件 | ✅ |
| 21 | `grep 残留 api.templates / 死类型` | 悬挂引用核查 | ✅ 无残留 |
| 22 | `docker compose build server frontend` | 镜像构建验证 | ✅ 通过 |
| 23 | `docker compose up -d --force-recreate server frontend` | 重启容器 | ✅ |
| 24 | `docker logs` 查 `DropLegacyTemplateTables` | 验 DROP 迁移执行 | ✅ |
| 25 | `psql pg_tables / pg_constraint` | 验 5 表已删、template_categories 保留、外键完好 | ✅ |
| 26 | `curl /diagrams /document-collections /agent/card-decks` | API 冒烟 | ✅ |
| 27 | `curl /templates /template-categories` | 验旧端点 404 | ✅ HTTP 404 |
| 28 | `curl POST /generation/runs` + 轮询 | paper 卡生成链路冒烟 | ✅ |

## 失败 / 学到的

1. **bootstrap 层「带 templates 名」≠ 旧系统**
   - `EnsureBuiltinDiagramSetsFromTemplates`、`MigrateMarkdownTemplatesToCollections`
     名字带 templates，实为当前活的图集/文档种子（读 `embed` 文件、不读 templates 表）
   - 教训：删除判定必须看**数据源与调用链**，不能凭文件名/函数名

2. **`migrate_doc_templates.go` 的辅助函数被要保留的文件复用**
   - `ensureDefaultCollectionForMigration` / `buildMinimalPlateContent` 被
     `migrate_markdown_templates.go` 调用；删文件前先把这 2 个函数迁过去

3. **`grep -rh ... | grep -v i18n` 无法排除定义文件**（沿用 202605192257 教训）
   - 核对 studio 类型引用时用 `grep --exclude` 在文件层排除 api.ts 自身定义
