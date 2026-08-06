# 现状分析：collaboration DTO 分布

## 当前实现位置

collaboration/comment 协议分组当前分散在三处：

- `dto_requests.go`：`UpsertCollaboratorRequest`、`CreateCommentThreadRequest`、`ReplyCommentRequest`
- `dto_responses.go`：`DocumentCollaboratorResponse`、`ListCollaboratorsResponse`、`DocumentCommentResponse`、`DocumentCommentThreadResponse`、`ListCommentThreadsResponse`
- `dto.go`：`toCollaboratorResponse`、`toCommentResponse`、`toCommentThreadResponse`

相关调用点：

- `handler_collaborators.go` 绑定 / 返回 collaborator DTO。
- `handler_comments.go` 绑定 comment request 并返回 comment thread response。
- `collaborators.go`、`comments.go` 使用 request 类型。
- `service_collaborators_test.go` 覆盖 collaborator 和 comment 权限路径。

## 领域约束

`CONTEXT.md` 与 ADR 0013 均说明团队/项目内共享走协作 ACL 层，不进入 visibility 枚举。本轮只移动协议代码，不调整 ACL 语义或统一资产模型。

## 问题

- collaboration/comment request、response、mapper 分散，Locality 不足。
- 通用 `dto.go` 中仍混合 collaborator/comment mapper，与 Proposal/Plan/Preset mapper 交织。
- 通用 `dto_responses.go` 中 response 类型仍按历史追加顺序排列，协作协议分组不清。

## 结论

本轮适合新增 `dto_collaboration.go`，把 collaborator/comment 协议 Module 收敛到一个文件。该切片不改变权限和业务语义。
