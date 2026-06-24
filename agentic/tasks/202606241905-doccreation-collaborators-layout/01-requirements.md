# 需求分析

## 背景

`pkg/api/doccreation/service.go` 已通过多片切分降到 1356 行，但 Document collaborator 的列表、添加、删除和 role 归一化仍留在根文件中。collaborator 是 Document 权限协作语义的一部分，接口小、调用面清楚，适合作为下一片低风险搬迁。

## 目标

- 把 Document collaborator 的公开方法和 role 归一化 helper 集中到独立文件。
- 保持 HTTP 路由、DTO、数据库 schema、错误语义和测试行为不变。
- 继续削薄 `service.go`，为后续拆 Proposal / validation / rendering 做准备。

## 非目标

- 不改变 collaborator 权限模型。
- 不移动 comment thread 的 ACL helper；comments 已有独立 `comments.go`。
- 不改 handler、DTO、数据库模型或 migration。
- 不新增 interface 或 adapter。

## 用户故事

作为维护者，我希望 Document collaborator 的权限入口集中在一个文件里，以便排查共享、授权和撤权行为时，不需要在 `service.go` 里定位。

## 输入输出

输入是当前 `service.go` 中的 collaborator 方法与 role helper；输出是新增 `pkg/api/doccreation/collaborators.go`，并从 `service.go` 删除对应实现。

## 影响范围

- `pkg/api/doccreation/service.go`
- 新增 `pkg/api/doccreation/collaborators.go`
- 本任务文档目录

## 约束

- 先完成需求、现状、设计文档，再改代码。
- 仅做同 package 机械搬迁，不改行为。
- 文档使用新加坡中文。
- 不派生子代理；当前工具规则要求用户明确要求子代理时才可派生。

## 风险

- `AddCollaborator` 使用 `gorm.ErrRecordNotFound` 和 `normalizeCollaboratorRole`；移动时需要补齐 import。
- `comments.go` 有自己的 commentable / resolve 权限 helper，本片不合并，避免扩大语义范围。

## 验收标准

- `ListCollaborators`、`AddCollaborator`、`RemoveCollaborator` 位于 `collaborators.go`。
- `normalizeCollaboratorRole` 位于 `collaborators.go`。
- `service.go` 不再包含上述 collaborator 实现。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
