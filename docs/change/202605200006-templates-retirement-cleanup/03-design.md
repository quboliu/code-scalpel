# 03 方案设计 — templates 下线收尾清理

## 文档信息

- Task ID: 202605200006-templates-retirement-cleanup
- 任务级别: P 级
- 日期: 2026-05-20

## Todo1：前端 run 类型收口

`web/app/src/lib/api.ts`：

- `GenerationRun`：`template_id`→`diagram_set_id`、`template_version_id`→
  `diagram_set_version_id`、`template?: GenerationTemplateSummary`→
  `diagram_set?: GenerationDiagramSetSummary`，新增 `reference_document_ids?: string[]`
- `ArtifactRunSummary`：6 个 `template_*` 字段 → `diagram_set_*`
- `GenerationTemplateSummary` → 重命名 `GenerationDiagramSetSummary`，删 `kind` 字段

消费方：`studio/runs/[runId]/page.tsx:88`、`studio/_components.tsx:355`/`:446`
的 `run.template?.name` → `run.diagram_set?.name`。

## Todo2：template_categories 改名

- `internal/models/template_category.go` → `diagram_set_category.go`，类型
  `TemplateCategory` → `DiagramSetCategory`，`TableName()` 返回 `"diagram_set_categories"`，
  自引用 `Parent *TemplateCategory` → `*DiagramSetCategory`
- `internal/models/diagram_set.go`：`Category *TemplateCategory` → `*DiagramSetCategory`
- `cmd/server/main.go`：AutoMigrate `&models.TemplateCategory{}` → `&models.DiagramSetCategory{}`
- 新增 `internal/bootstrap/rename_template_categories_table.go`，函数
  `RenameTemplateCategoriesTable(db)`：`ALTER TABLE IF EXISTS template_categories
  RENAME TO diagram_set_categories`，在 `cmd/server/main.go` AutoMigrate **之前**调用
  （与 `MigrateTemplateColumnsToDiagramSet` 同阶段）
- `drop_template_tables.go` 注释同步更新

幂等：`IF EXISTS` 使重复执行与 fresh DB（表不存在）均安全。

## Todo3：studio 子路由迁出

- `git mv` 三个文件：
  - `studio/_components.tsx` → `codesets/[id]/_components.tsx`
  - `studio/runs/[runId]/page.tsx` → `codesets/[id]/runs/[runId]/page.tsx`
  - `studio/artifacts/[artifactId]/page.tsx` → `codesets/[id]/artifacts/[artifactId]/page.tsx`
- 删除空 `studio/` 目录
- 全局替换链接 `/codesets/${id}/studio/runs/` → `/codesets/${id}/runs/`，
  `/codesets/${id}/studio/artifacts/` → `/codesets/${id}/artifacts/`（8 处）
- page 文件内 `import '../../_components'` 相对深度不变，无需改

## 接口/数据结构/配置变更

| 类别 | 详情 |
| --- | --- |
| DB schema | `template_categories` 表改名 `diagram_set_categories`（0 行） |
| 公共 API | 前端路由 `/codesets/[id]/studio/runs|artifacts/**` → `/codesets/[id]/runs|artifacts/**`；后端 API 不变 |
| 前端类型 | `GenerationRun`/`ArtifactRunSummary` 字段名对齐后端（前端本就该如此，非契约变更） |

## 兼容性影响

- 后端 API 契约不变；前端类型修正是修 bug（原类型与后端不符）
- 旧前端路由 `/studio/runs|artifacts` 失效 —— 无外部书签依赖，所有内部链接同步更新

## P 级附加内容

### 风险评估

| 风险 | 等级 | 缓解 |
| --- | --- | --- |
| RENAME 在 AutoMigrate 之后 → 重建空旧表 | 中 | 迁移在 AutoMigrate 之前调用，与现有 column-rename 同阶段 |
| 改名漏改引用致编译失败 | 中 | `go build ./...` + `docker build frontend` 兜底 |
| 外键随表改名失效 | 低 | PostgreSQL RENAME TO 自动维护 FK，约束名不变 |
| Todo3 链接漏改 → 死链 | 中 | grep 核查 + 浏览器验证 |

### 回滚方案

- Todo1/Todo3 纯前端：`git revert` 即可
- Todo2 表改名：`git revert` 后，反向 `ALTER TABLE diagram_set_categories RENAME
  TO template_categories`；0 行无数据补偿。或直接 revert + 重启让迁移按 revert 后
  代码处理（revert 后无 RENAME 调用，需手动反向 ALTER）

### 灰度/分批发布

dev 验证（编译 + 镜像 + DB + API 冒烟）→ staging → prod。表改名 0 行、低风险。

### 监控观察点

- server 启动日志：`RenameTemplateCategoriesTable` 完成、AutoMigrate 无 panic
- `diagram_sets` 查询正常（外键 `fk_diagram_sets_category` 完好）
- 浏览器：图集页、paper 卡产物详情页（新路径）可达

## 验证方案

1. `go build ./...` + `docker compose build server frontend` 通过
2. 重启 server，`\dt` 确认 `diagram_set_categories` 存在、`template_categories` 不存在
3. `\d diagram_sets` 确认外键完好
4. 浏览器/API 冒烟：图集列表、paper 卡生成、产物详情新路径
