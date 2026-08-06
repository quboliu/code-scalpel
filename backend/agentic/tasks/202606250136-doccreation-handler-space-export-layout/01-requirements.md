# 需求分析

## 背景

`doccreation` 的 Export to Space 语义已经在领域文档中明确：历史代码名 `PublishDraftToSpace` 表示把独立 `Document` 归入某个 Codeset 的 Space 文件树，不是发布到 Market。前序切片已经把 Export to Space 的 DTO、service implementation 与测试拆到独立文件，但 handler implementation 仍留在 `handler_documents.go` 中。

## 目标

- 将 `PublishDraft` handler implementation 从 `handler_documents.go` 移入新的 `handler_space_export.go`。
- 保持现有 HTTP route、handler 方法名、请求 DTO、响应 DTO、状态码、错误处理和 service 调用不变。
- 让 `handler_documents.go` 更聚焦 Document / Draft CRUD，提升维护 locality。

## 非目标

- 不重命名 `PublishDraft`、`PublishDraftToSpace`、`PublishDraftRequest`、`PublishDraftResponse` 等历史代码标识符。
- 不修改 `/doc-creation/drafts/:id/publish` route。
- 不调整 `SpacePublisher` seam、Adapter、service 行为或数据库结构。
- 不处理新的 Publish / Unpublish 到 Market 语义。

## 用户故事

作为维护 `doccreation` 的工程师，我希望 Export to Space 的 handler、DTO、service 和测试在文件布局上靠近同一领域概念，这样后续处理 Space publisher adapter、Revision provenance 或命名消歧时，不需要在 Document CRUD 文件里查找跨 Module 行为。

## 输入输出

- 输入：`pkg/api/doccreation/handler_documents.go` 中的 `PublishDraft` handler。
- 输出：新增 `pkg/api/doccreation/handler_space_export.go`，承载同一个 `PublishDraft` implementation；`handler_documents.go` 只保留 Document / Draft CRUD handler。

## 影响范围

- `pkg/api/doccreation/handler_documents.go`
- `pkg/api/doccreation/handler_space_export.go`
- 本任务目录下的流程文档

## 约束

- 必须保留现有 external Interface：route、method 名、JSON contract、HTTP status 和 service error 映射不变。
- 必须在代码改动前完成需求、现状和设计文档。
- 必须通过 `doccreation` 包测试、更宽 API / agent 测试、server 构建和 diff 检查。

## 风险

- 误改错误文案或 response contract，导致前端或 smoke 断言变化。
- 遗漏 import 清理，导致编译失败。
- 将 Export to Space 误改为新的 Publish 语义，造成领域词混淆。

## 验收标准

- `PublishDraft` 定义只位于 `handler_space_export.go`。
- `/drafts/:id/publish` 仍注册到 `h.PublishDraft`。
- `PublishDraft` body 与迁移前行为等价。
- 验证命令全部通过。
