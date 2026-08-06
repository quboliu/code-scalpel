# 现状分析

## 当前实现位置

`handler.go` 当前仍包含路由注册、共享辅助、协作者、Proposal、Comment、DLP、Paradigm 等多个 handler 族。评论线程相关函数位于 `ListProposals` 与 `GetProposalTrace` 之间。

## 评论相关函数

- `ListCommentThreads`
- `CreateCommentThread`
- `ReplyCommentThread`
- `ResolveCommentThread`

## 关键路径

- `RegisterRoutes` 注册草稿评论列表与创建路由，以及评论线程回复和解决路由。
- handler 通过 `currentUserID`、`parseIDParam`、`writeServiceError` 处理用户、参数和错误。
- Service 返回 thread 与 comments，再通过 `toCommentThreadResponse` 转为响应。

## 已知问题

- 评论 handler 与 Proposal handler 相邻，阅读时概念切换频繁。
- 总 handler 文件仍承担太多领域入口，局部性不足。

## 影响上下游

- 上游路由注册保持不变。
- 下游 Service、DTO 和响应转换保持不变。
- 现有 API 测试应继续通过。
