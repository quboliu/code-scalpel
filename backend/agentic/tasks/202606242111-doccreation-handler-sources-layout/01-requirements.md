# 需求分析

## 背景

`pkg/api/doccreation/handler.go` 经过前序切片后，主要剩余 route registration、`ListSourceDocuments` 和共享辅助函数。Service 层已有 `source_documents.go`，HTTP 层也应形成对应的局部文件。

## 目标

- 将 source documents 相关 HTTP handler 从 `handler.go` 迁移到独立文件。
- 保持 `/doc-creation/source-documents` 路由行为不变。
- 让 `handler.go` 更接近只承载路由注册和共享辅助。

## 非目标

- 不修改 source document 查询逻辑。
- 不修改 Document / SourceDocument DTO。
- 不调整路由注册或 Service 调用。
- 不处理共享辅助函数迁移。

## 用户故事

作为维护者，我希望 source documents 的 HTTP 入口与 `source_documents.go` Service 实现对应，这样排查创作源文档候选时，可以快速定位 handler。

## 输入输出

- 输入：`handler.go` 中的 `ListSourceDocuments`。
- 输出：新增 `handler_sources.go`，并从 `handler.go` 删除该函数。

## 影响范围

- `pkg/api/doccreation/handler.go`
- `pkg/api/doccreation/handler_sources.go`
- 本任务文档目录

## 约束

- 只做同包机械搬迁。
- `RegisterRoutes` 不变。
- 先落任务文档，再改代码。
- 验证范围与前序 handler 拆分保持一致。

## 风险

- 本切片函数很小，主要风险是遗漏 `net/http` import 或误动共享辅助函数。

## 验收标准

- `ListSourceDocuments` 只存在于 `handler_sources.go`。
- `RegisterRoutes` 未发生行为变更。
- 必要测试、构建与空白检查通过。
