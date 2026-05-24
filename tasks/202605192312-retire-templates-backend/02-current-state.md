# 02 现状分析 — M7 物理下线 templates 后端资产

## 文档信息

- Task ID: 202605192312-retire-templates-backend
- 日期: 2026-05-19

## 后端包

`pkg/api/{template,extraction,doclink}` 各含 `dto.go` / `handler.go` / `service.go`，
**仅被 `pkg/api/router.go` 引用**（import + service/handler 创建 + RegisterRoutes）。

| 包 | 用到的模型 | 结论 |
| --- | --- | --- |
| `template` | `Template` / `TemplateVersion` / `TemplateCategory` | 纯旧系统 |
| `extraction` | `TemplateExtraction` / `TemplateVersion` | 纯旧系统（不碰新 `DiagramSetExtraction`） |
| `doclink` | `DocumentLink` / `Template` | 纯旧系统（`DocumentLink` 挂在 `models.Template` 上） |

## 模型引用图

| 模型 | 被引用处（排除 internal/models） | 删除判定 |
| --- | --- | --- |
| `Template` | template/doclink 包、workspace、main.go、seed_templates、migrate_doc_templates | 删 |
| `TemplateVersion` | template/extraction 包、workspace、main.go、seed_templates、migrate_doc_templates | 删 |
| `TemplateExtraction` | extraction 包、main.go | 删 |
| `CodesetTemplate` | workspace、main.go | 删 |
| `DocumentLink` | doclink 包、main.go | 删 |
| `TemplateCategory` | template 包、main.go | **保留** |

## 关键约束：必须保留的「带 templates 名」资产

| 资产 | 为什么必须保留 |
| --- | --- |
| `template_categories` 表 | `diagram_sets` 有外键 `fk_diagram_sets_category → template_categories`；`models.DiagramSet.Category *TemplateCategory` 复用该表 |
| `models.TemplateCategory` | 上述表的 GORM 模型 |
| `bootstrap/templates/` 目录 | `{mermaid,graphviz,d2,plantuml}` 是 `EnsureBuiltinDiagramSetsFromTemplates` 的 `//go:embed` 源；`markdown*` 是 `MigrateMarkdownTemplatesToCollections` 的 embed 源 |
| `migrate_diagram_templates.go` | `EnsureBuiltinDiagramSetsFromTemplates` 是**当前活的**图集 builtin 种子，读 embed 文件、不读 templates 表 |
| `migrate_markdown_templates.go` | `MigrateMarkdownTemplatesToCollections` 是**当前活的** markdown 文档种子，embed → documents，不读 templates 表 |
| `seed_templates.go` 中 `ReadDocFrameworkFile` / `DocTemplateRegistry` / embed 变量 | 被 `BackfillDocumentFrameworks`（活）与 `MigrateMarkdownTemplatesToCollections`（活）依赖 |

## bootstrap 层判定

| 文件 / 函数 | 数据源 | 判定 |
| --- | --- | --- |
| `seed_templates.go` / `EnsureSystemTemplates` | templates 表 | 删函数（裁剪文件） |
| `seed_templates.go` / `ReadDocFrameworkFile` + `DocTemplateRegistry` + embed | embed FS | 保留 |
| `migrate_doc_templates.go` / `MigrateDocTemplatesToCollections` | **读 templates 表**，已被 markdown 直连版取代 | 删文件 |
| `migrate_markdown_templates.go` | embed → documents | 保留 |
| `migrate_diagram_templates.go` | embed → diagram_sets | 保留 |
| `migrate_template_to_diagramset_columns.go` | 纯 SQL 列改名 | 保留 |

## workspace 现状

`pkg/api/workspace` 含新旧两套绑定：

- **旧**：`ListBindings` / `BindTemplate` / `UnbindTemplate` / `UploadTemplate` →
  路由 `GET/POST /templates`、`DELETE /templates/:bindingId`、`POST /upload-template`
  （均挂 `dep` 弃用中间件），用 `CodesetTemplate` / `Template` / `TemplateVersion`
- **新**：`ListDiagramSetBindings*` / `BindDiagramSet*` / `UnbindDiagramSet*` →
  路由 `GET/POST/DELETE /diagram-sets`

旧的一套需随 M7 删除。

## DB 现状

5 张待删表均 **0 行**。外键依赖（决定 DROP 顺序）：

```text
document_links     → templates(×2)
codeset_templates  → templates / template_versions / projects
template_versions  → templates
templates          → template_categories / users
template_extractions → template_versions（FK 名 fk_*，需核）
```

DROP 顺序（叶子优先）：`document_links` → `template_extractions` → `codeset_templates`
→ `template_versions` → `templates`。`template_categories` 不删。

## 前端现状

- `api.ts` 仍有 `templates`（行 ~1620）、`extractions`（行 ~1839）、doclink、
  `workspace.*Template*` 命名空间，调 `/templates`、`/template-categories`、
  `/templates/:id/extractions`、`/projects/:id/workspace/templates` 等
- 唯一引用 `api.templates` 的组件 `components/templates/template-list.tsx` 是**孤儿组件**
  （无任何页面 import），属死代码
- `/template-categories` 接口当前仅前端 `api.templateCategories` 调用；新图集 UI 未用

## 已知问题

- `template_categories` 表名/模型名是历史命名债，本任务保留不改名（独立任务）
