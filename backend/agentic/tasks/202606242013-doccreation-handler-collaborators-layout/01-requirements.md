# 需求分析

## 背景

`pkg/api/doccreation/handler.go` 已拆出 Document、Plan、Preset、Comment、Proposal、DLP 等 handler 文件，但 Collaborator 相关 HTTP handler 仍留在总文件中。Doc Workbench ADR 0008 将 collaborators 归为渐进式抽屉/弹层能力，适合从主 handler 文件中分离。

## 目标

- 将 Collaborator 相关 HTTP handler 从 `handler.go` 迁移到独立文件。
- 保持 `/doc-creation/drafts/:id/collaborators` 相关路由行为不变。
- 继续降低 `handler.go` 的体积和概念混杂度。

## 非目标

- 不修改协作者权限、角色或成员管理逻辑。
- 不调整路由注册、DTO 或 Service 调用。
- 不处理前端协作 UI。
- 不处理依赖安全告警。

## 用户故事

作为维护者，我希望协作者的列表、添加和移除入口集中在一个文件中，这样排查文档协作能力时，可以直接定位 HTTP 层实现。

## 输入输出

- 输入：`handler.go` 中的 `ListCollaborators`、`AddCollaborator`、`RemoveCollaborator`。
- 输出：新增 `handler_collaborators.go`，并从 `handler.go` 删除上述函数。

## 影响范围

- `pkg/api/doccreation/handler.go`
- `pkg/api/doccreation/handler_collaborators.go`
- 本任务文档目录

## 约束

- 只做同包机械搬迁。
- `RegisterRoutes` 不变。
- 先落任务文档，再改代码。
- 验证范围与前序 handler 拆分保持一致。

## 风险

- `RemoveCollaborator` 直接解析 `userId` 参数，需要新文件保留 `uuid` import。
- 协作者 handler 当前与 source documents 和 template-from-draft 相邻，删除时需避免误动相邻函数。

## 验收标准

- 三个 Collaborator handler 只存在于 `handler_collaborators.go`。
- `RegisterRoutes` 未发生行为变更。
- 必要测试、构建与空白检查通过。
