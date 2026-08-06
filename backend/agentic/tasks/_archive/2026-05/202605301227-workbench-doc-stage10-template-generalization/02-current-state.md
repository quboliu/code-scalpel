# 02-current-state.md

## 当前实现位置

- 模板模型已存在于 `internal/models/doc_creation.go`：`DocumentTemplate` 与 `DocumentTemplateVersion`，支持 `visibility`、`owner_id`、`default_version_id` 和版本号。
- server AutoMigrate 已包含模板表，系统启动时会 seed system document templates。
- Doc Creation 已提供 `GET /doc-creation/templates`，返回 system 模板和当前用户 owner private 模板版本。
- Workbench Doc 前端已经能列出模板并在创建 plan 时传 `document_template_version_id`。

## 当前缺口

- 没有从 Workbench Doc 草稿或 revision 创建模板的 API。
- 没有把具体文档泛化成 `{{ title }}` / `{{ goal }}` 变量化模板的能力。
- 没有清理 Workbench Doc provenance 的脱敏流程，例如 citation footnotes、`workbench-doc-diagram` marker、UUID、来源字段说明。
- 前端没有“保存为模板”入口。

## 可复用能力

- `findOwnedDocumentWithDB` / `findOwnedRevisionWithDB` 可保证只有 owner 能从自己的草稿创建模板。
- `ListTemplates` 已可展示 owner private 模板，因此新建模板后无需新增模板列表接口。
- `renderTemplateMarkdown` 已支持 `{{ title }}` 和 `{{ goal }}` 替换，适合把成功文档泛化为模板正文。

## 风险

- `DocumentTemplate.Slug` 是全局唯一，私有模板也需要避免 slug 冲突。
- Sanitizer 只能覆盖规则化 provenance，不能替代完整 DLP。
- 如果模板正文保留 citation 脚注，后续生成文档会携带旧项目证据，必须清理。
