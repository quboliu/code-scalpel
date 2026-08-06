# 需求分析

## 背景

`pkg/api/doccreation/handler.go` 已拆出 Document、Plan、Preset 等 handler 文件，但评论线程相关 HTTP handler 仍留在总文件中。评论是 Document 协作能力的一部分，函数集合完整且边界清楚。

## 目标

- 将评论线程相关 HTTP handler 从 `handler.go` 迁移到独立文件。
- 保持 `/doc-creation/drafts/:id/comments` 与 `/doc-creation/comments/:id/*` 路由行为不变。
- 继续降低 `handler.go` 的体积和概念混杂度。

## 非目标

- 不修改评论业务逻辑。
- 不改协作者、Proposal、DLP 或 Paradigm handler。
- 不调整路由注册或请求响应契约。
- 不处理测试大文件拆分。

## 用户故事

作为维护者，我希望评论线程的列表、创建、回复和解决操作集中在同一文件中，以便排查协作相关问题时能快速定位 HTTP 层入口。

## 输入输出

- 输入：`handler.go` 中的 `ListCommentThreads`、`CreateCommentThread`、`ReplyCommentThread`、`ResolveCommentThread`。
- 输出：新增 `handler_comments.go`，并从 `handler.go` 删除上述函数。

## 影响范围

- `pkg/api/doccreation/handler.go`
- `pkg/api/doccreation/handler_comments.go`
- 本任务文档目录

## 约束

- 仅做同包机械搬迁。
- 先完成分析与设计文档再改代码。
- 验证范围保持与前序 handler 拆分一致。

## 风险

- 评论 handler 使用 `net/http` 状态码，迁移后新文件需要正确 import。
- 函数位于 Proposal handler 前后，删除时需避免误删 `ListProposals` 或 `GetProposalTrace`。

## 验收标准

- 评论 handler 只存在于 `handler_comments.go`。
- `RegisterRoutes` 不变。
- 必要测试、构建与空白检查通过。
