# 02 现状分析 — templates 下线收尾清理

## 文档信息

- Task ID: 202605200006-templates-retirement-cleanup
- 日期: 2026-05-20

## Todo1：前端 run 类型现状

后端任务 202605191058 已把 `GenerationRunResponse` / `ArtifactRunSummary` 改为
`diagram_set_*`，但前端 `api.ts` 类型未同步：

| 前端 interface | 现状 stale 字段 | 后端实际 |
| --- | --- | --- |
| `GenerationRun` | `template_id` / `template_version_id` / `template?: GenerationTemplateSummary` | `diagram_set_id` / `diagram_set_version_id` / `diagram_set` / `reference_document_ids` |
| `ArtifactRunSummary` | `template_id/name/slug/version_id/version_no/title`（6 个 template_*) | `diagram_set_id/name/slug/version_id/version_no/title` |
| `GenerationTemplateSummary` | 含多余 `kind` 字段 | 后端 `GenerationDiagramSetSummary`：id/name/slug/engine/version_id/version_no/version_title |

消费方（读 `run.template`）：
- `studio/runs/[runId]/page.tsx:88`、`studio/_components.tsx:355` / `:446`

`run.template_id` / `template_version_id` / `ArtifactRunSummary.template_*` 经 grep
确认**无任何页面读取**，仅是 interface 死字段。

observability 的 `template_name`（`observability/dto.go:214` + 前端
`ObservabilityGenerationRun` + `tasks/generation/page.tsx:113`）前后端一致，
本任务不动（见 01 非目标）。

## Todo2：template_categories 现状

| 资产 | 现状 |
| --- | --- |
| 表 `template_categories` | 0 行；`TableName()` 返回 `"template_categories"` |
| `models.TemplateCategory` | `internal/models/template_category.go`，含自引用 `Parent *TemplateCategory` |
| `models.DiagramSet.Category` | `Category *TemplateCategory`（`diagram_set.go:72`） |
| `cmd/server/main.go` | AutoMigrate 列表含 `&models.TemplateCategory{}` |
| `drop_template_tables.go` | 注释提及 `template_categories` |
| 外键 | `diagram_sets.category_id → template_categories(id)`（约束名 `fk_diagram_sets_category`） |

`TemplateCategory` 后端引用文件：`template_category.go` / `diagram_set.go` /
`main.go` / `drop_template_tables.go`（注释）。前端 `api.ts` 的 `TemplateCategory`
类型已在 202605192312 删除，无前端引用。

PostgreSQL `ALTER TABLE ... RENAME TO` 会自动保持外键有效，约束名不变。

## Todo3：studio 子路由现状

```text
codesets/[id]/studio/
├── _components.tsx               # runs + artifacts 共用
├── runs/[runId]/page.tsx
└── artifacts/[artifactId]/page.tsx
```

`/studio/` 下已无 `page.tsx`（202605192257 已删工作台页）。

指向 studio 子路由的链接（待改）：

| 文件:行 | 链接 |
| --- | --- |
| `agent/page.tsx:744` | `studio/artifacts/${id}` |
| `agent/run/[slug]/page.tsx:562` | `studio/artifacts/${id}` |
| `studio/_components.tsx:369` | `studio/runs/${id}` |
| `studio/_components.tsx:413` | `studio/artifacts/${id}` |
| `studio/runs/[runId]/page.tsx:175` | `studio/artifacts/${id}` |
| `studio/artifacts/[artifactId]/page.tsx:220` | `studio/runs/${id}` |
| `studio/artifacts/[artifactId]/page.tsx:243` | `studio/artifacts/${id}` |
| `tasks/generation/page.tsx:98` | `studio/runs/${id}` |

runs/artifacts 页 import `../../_components`（深度 2）。迁到 `codesets/[id]/runs`
与 `codesets/[id]/artifacts` 后，`_components` 放 `codesets/[id]/_components`，
相对路径仍是 `../../_components`，**page 文件内 import 语句无需改**。

## 已知问题

- observability `template_name` 命名旧但前后端一致，本任务不处理
