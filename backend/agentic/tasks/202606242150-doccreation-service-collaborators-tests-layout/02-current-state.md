# 现状分析

## 当前实现位置

`service_test.go` 当前包含 collaborator 相关测试：

- `TestCommentThreadsRespectCommenterPermissions`
- `TestCollaboratorReadAndEditRoles`
- `TestCollaboratorManagementOwnerOnly`

这些测试分别位于文件中段和尾段，和 Proposal / preset / helper 测试混排。

## 关键路径

测试覆盖以下行为：

- commenter 可以创建 / 回复评论，viewer 不能创建评论，owner 可以 resolve。
- viewer 可读不可改，editor 可编辑并产生 Revision。
- 只有 owner 可以管理 collaborators，editor 不能添加 collaborator。

## 已知问题

collaborator 和 comment permission 测试横跨文件不同位置，维护权限逻辑时需要搜索多个区域。生产实现已经拆到 `collaborators.go` 与 `comments.go`，测试 locality 落后。

## 影响上下游

本次只移动测试函数。同 package 下仍可复用 `newDocCreationTestDB`、`seedDocCreationProposalFixture` 和 `stringPtr`。

## 架构判断

`service_collaborators_test.go` 不是新 seam，只是把 collaborator 权限测试 slice 放到独立文件，提高 locality。该文件删除后复杂度会回流到综合测试文件。
