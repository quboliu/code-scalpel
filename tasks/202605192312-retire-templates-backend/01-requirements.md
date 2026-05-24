# 01 需求分析 — M7 物理下线 templates 后端资产

## 文档信息

- Task ID: 202605192312-retire-templates-backend
- 任务级别: P 级（DB 结构变更：DROP 5 张表 + 公共接口删除）
- 日期: 2026-05-19
- 前置任务: 202605191058（templates → diagram-sets 迁移）、202605192257（下线 Studio 工作台）

## 需求背景

templates 系统已被 diagram-sets + doc-collections 完全替代：
- 任务 202605182307 完成数据融合，`/templates` 接口加 Deprecation 头
- 任务 202605191058 把 Studio + agent 全链路切到新 API
- 任务 202605192257 下线 Studio 工作台页

目前 `pkg/api/{template,extraction,doclink}` 三个后端包、6 个模型、5 张 DB 表已无活
业务引用，仅剩 router 注册与 AutoMigrate 还挂着。本任务（M7）物理下线这些残留资产。

## 目标与非目标

### 目标

1. 删除 `pkg/api/{template,extraction,doclink}` 三个后端包
2. 删除已无引用的 templates 相关模型与一次性迁移 bootstrap
3. DROP 已无业务用途的 templates 相关 DB 表
4. 清理 workspace 旧 codeset-template 绑定、router 注册、前端死命名空间

### 非目标

- 不删 `template_categories` 表与 `models.TemplateCategory`（见约束）
- 不删 `bootstrap/templates/` 内容目录（见约束）
- 不重命名 `TemplateCategory` / `template_categories`（命名债，留独立任务）

## 影响范围

- 后端包：`pkg/api/template`、`pkg/api/extraction`、`pkg/api/doclink`
- 模型：`template.go`、`template_version.go`、`template_extraction.go`、`codeset_template.go`、`document_link.go`
- bootstrap：`seed_templates.go`（裁剪）、`migrate_doc_templates.go`、`migrate_markdown_templates.go`（删除）
- 编辑：`router.go`、`pkg/api/workspace/*`、`cmd/server/main.go`
- DB：DROP `templates` / `template_versions` / `template_extractions` / `codeset_templates` / `document_links`
- 前端：`api.ts` 死命名空间、孤儿组件 `components/templates/template-list.tsx`

## 约束条件（现状分析得出的硬约束）

1. **`template_categories` 表必须保留**：`diagram_sets` 有外键 `fk_diagram_sets_category → template_categories`，新图集系统复用该表
2. **`bootstrap/templates/` 内容目录必须保留**：是 `EnsureBuiltinDiagramSetsFromTemplates`（新图集 builtin 种子）的 `//go:embed` 源
3. **`seed_templates.go` 不能整文件删除**：其中 `ReadDocFrameworkFile` 被 `BackfillDocumentFrameworks`（活）调用
4. **`migrate_diagram_templates.go` 必须保留**：`EnsureBuiltinDiagramSetsFromTemplates` 是当前活的图集种子，名字带 templates 但读 embed 文件、不读 templates 表
5. DB 5 张待删表均为 0 行，无数据迁移负担
6. 落盘文档使用新加坡中文

## 风险点

- 漏改某处对已删模型/包的引用 → 编译失败（可被 `go build` 兜住）
- 误删 `template_categories` → `diagram_sets` 外键断裂、图集功能崩溃
- DROP TABLE 顺序错误 → 外键依赖导致 DROP 失败
- 前端删命名空间漏改活引用 → 前端构建失败

## 验收标准

| ID | 验收项 |
| --- | --- |
| AC1 | `pkg/api/{template,extraction,doclink}` 已删除 |
| AC2 | 5 个 templates 相关模型已删除，`template_category.go` 保留 |
| AC3 | `go build ./...` 通过 |
| AC4 | 5 张表已 DROP，`template_categories` 仍在且 `diagram_sets` 外键完好 |
| AC5 | `docker compose build server + frontend` 通过 |
| AC6 | 图集/文档集/paper 卡功能不回退（API 冒烟） |
| AC7 | 5 份交付文档 + P 级附加内容齐全 |
