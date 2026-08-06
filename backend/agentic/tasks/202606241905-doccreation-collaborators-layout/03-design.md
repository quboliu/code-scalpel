# 方案设计

## 候选方案

### 方案 A：只移动公开 collaborator 方法

移动 `ListCollaborators`、`AddCollaborator`、`RemoveCollaborator`，保留 `normalizeCollaboratorRole` 在 `service.go`。

优点是移动范围最小；缺点是删除测试不理想：collaborator role 规则仍留在通用 helper 区，locality 不完整。

### 方案 B：移动公开方法和 role helper

把三个公开方法和 `normalizeCollaboratorRole` 一起移到 `collaborators.go`。

优点是 collaborator module 的接口和直接实现集中。缺点是 `collaborators.go` 需要导入 `gorm`、`strings` 等依赖，但这是机械搬迁成本。

### 方案 C：同时移动 comments ACL helper

在方案 B 基础上，把 `findCommentableDocumentWithDB` 和 `ensureCanResolveCommentThreadWithDB` 也移到 collaborator 文件。

优点是权限相关代码更集中；缺点是 comment thread 的行为文件已经是 `comments.go`，同时移动会扩大范围并让本片混入 comment 语义。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/api/doccreation/collaborators.go`。
2. 从 `service.go` 机械搬迁：
   - `ListCollaborators`
   - `AddCollaborator`
   - `RemoveCollaborator`
   - `normalizeCollaboratorRole`
3. `gofmt` 后运行聚焦测试、相关包测试、server 构建和 diff 检查。

## 接口与数据结构

无变更。没有新增路由、DTO、模型字段或 migration。

## 兼容性

同 package 搬迁不影响调用方；handler 继续调用同一 `Service` 方法。

## 回滚方案

如验证失败，删除 `collaborators.go` 并把搬迁内容恢复到 `service.go` 原位置即可。由于无 schema 和接口变更，不涉及数据回滚。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/collaborators.go`
- `rg` 确认 collaborator 方法和 role helper 落在 `collaborators.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
