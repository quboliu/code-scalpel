# 现状分析

## 当前实现位置

Template 相关实现当前分散在 `pkg/api/doccreation/service.go`：

- 约 50 行：`templateUUIDPattern`、`templateCitationMarkerPattern`
- 约 1414-1557 行：`ListTemplates`、`CreateTemplateFromDraft`
- 约 1830-1958 行：`uniqueTemplateSlugWithDB`、`generalizeTemplateMarkdown`、`replaceFirstH1WithTemplateTitle`、`sanitizeWorkbenchTemplateMarkdown`、`slugifyTemplateSlug`、`firstNonEmpty`、`appendUniqueString`

## 关键路径

1. handler 调用 `Service.ListTemplates` 获取当前用户可见的 active writing paradigms。
2. handler 调用 `Service.CreateTemplateFromDraft` 从 Document 当前 Revision 或指定 Revision 创建私有 Document Template。
3. 创建时 `generalizeTemplateMarkdown` 将文档标题泛化为 `{{ title }}`。
4. 开启 sanitize 时，先清理 Workbench provenance，再通过 DLP redaction 处理敏感内容。
5. `uniqueTemplateSlugWithDB` 保证模板 slug 不冲突。

## 上下游关系

- 上游：Document / Revision / handler / DLP scanner。
- 下游：DocumentTemplate / DocumentTemplateVersion / TemplateVersionResponse。
- 横向复用：`paradigm.go` 和 `distill.go` 复用 `uniqueTemplateSlugWithDB`、`firstNonEmpty`。

## 已知问题

- Template 创建逻辑已经与 Document CRUD、Plan、Proposal、DLP endpoint 逻辑分离，但文件上仍在 `service.go` 中间。
- Template helper 位于 `createDocumentInTx` 后面，和模板 handler 方法相距数百行，locality 差。
- 当前只有一个数据库实现，不适合引入 repository interface；按 deletion test，这会增加浅 seam。

## 现有验证

- `TestCreateTemplateFromDraftSanitizesWorkbenchProvenance` 覆盖从 Draft 创建模板、provenance 清理、DLP redaction、`ListTemplates` 可见性。
- `TestCreatePlanAddsTemplateRecommendation` 覆盖 Plan 创建时模板推荐对 `ListTemplates` 的依赖。
- `paradigm_service_test.go` 覆盖 Paradigm 与 `ListTemplates` 的可见性交互。
- `distill_test.go` 覆盖 Distillation 创建/更新模板版本。

## ADR / 领域约束

- `CONTEXT.md` 定义模板为写作范式 / Document Template，不是 markdown 大纲。
- ADR 0011 定义 Document Template as Writing Paradigm，`body_markdown` 当前仍是 markdown 主路径。
- ADR 0013 要求资产遵循 owner + visibility 模型，本轮不改变可见性规则，只移动实现位置。
