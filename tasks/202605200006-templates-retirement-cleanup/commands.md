# 命令与工具记录

## 文档信息

- Task ID: 202605200006-templates-retirement-cleanup
- 日期: 2026-05-20

## 命令记录

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `grep GenerationRun / ArtifactRunSummary / template_*` | Todo1 现状摸底 | ✅ 前端类型 stale |
| 2 | `grep TemplateCategory (Go)` + `cat template_category.go` | Todo2 现状摸底 | ✅ |
| 3 | `grep studio/runs|artifacts 链接` | Todo3 现状摸底 | ✅ 8 处链接 |
| 4 | Edit `api.ts` ×3 | GenerationRun/ArtifactRunSummary/Summary 类型对齐 diagram_set | ✅ |
| 5 | Edit `studio/runs page` + `_components.tsx` ×2 | `run.template?.name` → `run.diagram_set?.name` | ✅ |
| 6 | `git mv internal/models/template_category.go diagram_set_category.go` | 模型文件改名 | ✅ |
| 7 | Write `diagram_set_category.go` | `TemplateCategory` → `DiagramSetCategory` | ✅ |
| 8 | Edit `diagram_set.go` | `Category *TemplateCategory` → `*DiagramSetCategory` | ✅ |
| 9 | Edit `cmd/server/main.go` ×2 | AutoMigrate 改名 + 加 RENAME 调用 | ✅ |
| 10 | Write `rename_template_categories_table.go` | idempotent RENAME 迁移 | ✅ |
| 11 | Edit `drop_template_tables.go` | 注释同步 | ✅ |
| 12 | `go build ./...` | 后端编译验证 | ✅ |
| 13 | `git mv` ×3（studio 子路由 → codesets/[id]/） | 迁移路由文件 | ✅ |
| 14 | `rmdir studio` | 删空目录 | ✅ |
| 15 | `sed -i s#/studio/runs|artifacts/#...#` ×6 文件 | 改 8 处链接 | ✅ |
| 16 | `grep /studio/` | 残留核查 | ✅ 无残留 |
| 17 | `docker compose build server frontend` | 镜像构建验证 | ✅ |
| 18 | `docker compose up -d` + `psql \dt` | DB 表改名验证 | ✅ |
| 19 | `curl` 图集/paper 卡冒烟 | API 验证 | ✅ |

## 失败 / 学到的

1. **studio 子路由迁移：相对 import 深度守恒**
   - `runs/[runId]/page.tsx` 与 `_components.tsx` 一起向上移一层（去掉 `studio/`），
     `../../_components` 相对距离不变 → page 文件内 import 语句无需改
   - 教训：成组移动同一子树时，若内部相对引用的双方都平移相同层数，相对路径自动保持

2. **observability `template_name` 不在收口范围**
   - 该字段前后端一致（仅命名旧），改它属公共 API 契约变更且无功能收益，本任务不动
