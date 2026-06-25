# 需求分析

## 背景

`service_test.go` 已拆出 DLP、web、source 等测试簇，但仍包含 collaborator 权限和 comment 权限测试。生产代码已有 `collaborators.go`、`comments.go` 与 `handler_collaborators.go`、`handler_comments.go`，测试布局仍未跟上。

## 目标

- 将 collaborator / comment 权限相关服务测试从 `service_test.go` 拆入 `service_collaborators_test.go`。
- 保持测试函数名、断言和 fixture 使用方式不变。
- 继续降低 `service_test.go` 体积和职责混杂度。

## 非目标

- 不修改 collaborator 或 comment implementation。
- 不重构共享 fixture。
- 不移动 source / DLP / web 测试，它们已各自独立。
- 不移动 Proposal 或 publish 测试。

## 用户故事

作为维护者，我希望修改 Document collaborator 权限逻辑时，可以直接打开 `service_collaborators_test.go` 找到对应服务级测试。

作为后续重构执行者，我希望 `service_test.go` 逐步从综合测试文件变成共享 fixture 与基础 helper 测试的容器。

## 输入输出

- 输入：
  - `TestCommentThreadsRespectCommenterPermissions`
  - `TestCollaboratorReadAndEditRoles`
  - `TestCollaboratorManagementOwnerOnly`
- 输出：新增 `pkg/api/doccreation/service_collaborators_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_collaborators_test.go`

## 约束

- 只移动测试，不改断言语义。
- 保留共享 `seedDocCreationProposalFixture` 在 `service_test.go`。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新测试文件 import 不完整会导致编译失败。
- 如果遗漏 comment 权限测试，collaborator role 的权限测试 locality 仍不完整。

## 验收标准

- `service_collaborators_test.go` 包含上述 3 个测试。
- `service_test.go` 不再包含 collaborator / comment 权限测试函数。
- 验证命令通过。
