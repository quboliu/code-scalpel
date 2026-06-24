# 需求分析

## 背景

`pkg/api/doccreation/service.go` 仍有 3180 行，包含 Document、Plan、Preset、Template、DLP、引用渲染等多组职责。当前 Workbench 中 Document Template（写作范式）的列表、从 Draft 创建、slug 去重、markdown 泛化和 provenance 清洗逻辑仍混在 `service.go` 中。

这组逻辑已经是一个相对完整的 Template module，并且与 `paradigm.go`、`distill.go` 共享部分模板资产 helper。把它集中到独立文件可以提升 locality。

## 目标

- 新增 `pkg/api/doccreation/templates.go`。
- 将 `ListTemplates`、`CreateTemplateFromDraft` 以及模板 slug / markdown 泛化 helper 从 `service.go` 移入新文件。
- 保持 handler、返回类型、数据库写入语义、DLP 调用语义不变。
- 保持 `paradigm.go`、`distill.go` 对 `uniqueTemplateSlugWithDB` / `firstNonEmpty` 的包内复用不变。

## 非目标

- 不改写作范式的数据模型。
- 不改 Paradigm / Distillation 工作流。
- 不改资产可见性、Fork/Reference 语义。
- 不改 DLP scanner 行为。
- 不处理安全漏洞告警。

## 用户故事

作为维护 Doc Workbench 的工程师，我希望从 Draft 创建写作范式、模板列表查询、slug 去重和泛化清洗规则集中在 `templates.go`，这样排查模板创建、DLP 清洗或 slug 冲突时，不需要在 `service.go` 中跨越多个不相邻区域查找。

## 输入输出

- 输入：`service.go` 中 Template 创建/列表方法与 helper。
- 输出：新增 `templates.go` 承载同一实现；调用点不改名。

## 影响范围

- 后端包：`pkg/api/doccreation`。
- handler：`CreateTemplateFromDraft`、`ListTemplates` 调用不变。
- 横向复用：`paradigm.go` 与 `distill.go` 仍复用模板 helper。
- 测试：现有 `TestCreateTemplateFromDraftSanitizesWorkbenchProvenance`、`TestCreatePlanAddsTemplateRecommendation`、paradigm 相关测试覆盖主要路径。

## 约束

- 先文档、后改代码。
- 只做文件布局，不做行为重构。
- 文档使用新加坡中文。
- 命令执行记录写入 `commands.md`。

## 风险

- 新文件 imports 遗漏会导致编译失败。
- 移动 regex pattern 后若未清理 `service.go` import，会产生 unused import。
- 若移动 helper 不完整，`paradigm.go` / `distill.go` 可能编译失败。

## 验收标准

- `service.go` 不再包含 `ListTemplates`、`CreateTemplateFromDraft`、`uniqueTemplateSlugWithDB`、`generalizeTemplateMarkdown`、`sanitizeWorkbenchTemplateMarkdown`、`slugifyTemplateSlug`、`firstNonEmpty`、`appendUniqueString`。
- `templates.go` 包含上述实现和 template regex pattern。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
