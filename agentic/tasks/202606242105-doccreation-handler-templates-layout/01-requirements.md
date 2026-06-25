# 需求分析

## 背景

`pkg/api/doccreation/handler.go` 已拆出写作范式、协作者、DLP、Proposal 等 handler 文件，但模板相关 HTTP handler 仍留在总文件中。Service 层已有 `templates.go`，HTTP 层也应形成对应的局部文件。

## 目标

- 将模板相关 HTTP handler 从 `handler.go` 迁移到独立文件。
- 保持 `/doc-creation/templates` 与 `/doc-creation/drafts/:id/templates` 路由行为不变。
- 继续降低 `handler.go` 的体积和概念混杂度。

## 非目标

- 不修改写作范式 / Document Template 的数据模型。
- 不修改从 Draft 创建模板的 DLP 处理逻辑。
- 不调整 `ListSourceDocuments`，该入口留给后续 source handler 切片。
- 不调整路由注册、DTO 或 Service 调用。

## 用户故事

作为维护者，我希望模板列表和从 Draft 创建模板的 HTTP 入口集中在一个文件中，这样排查模板候选和模板创建链路时，可以直接从 `handler_templates.go` 进入。

## 输入输出

- 输入：`handler.go` 中的 `CreateTemplateFromDraft`、`ListTemplates`。
- 输出：新增 `handler_templates.go`，并从 `handler.go` 删除上述函数。

## 影响范围

- `pkg/api/doccreation/handler.go`
- `pkg/api/doccreation/handler_templates.go`
- 本任务文档目录

## 约束

- 只做同包机械搬迁。
- `RegisterRoutes` 不变。
- 先落任务文档，再改代码。
- 验证范围与前序 handler 拆分保持一致。

## 风险

- `CreateTemplateFromDraft` 返回 DLP 扫描结果和 finding 响应，迁移时必须保持响应结构不变。
- `ListTemplates` 当前有重复注释，搬迁时不做行为外的文案清理，避免扩大范围。

## 验收标准

- 两个 Template handler 只存在于 `handler_templates.go`。
- `RegisterRoutes` 未发生行为变更。
- 必要测试、构建与空白检查通过。
