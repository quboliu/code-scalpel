# 方案设计

## 候选方案

### 方案 A：保持现状

不拆 collaborator 测试。优点是零改动；缺点是权限测试继续分散在综合测试文件中。

### 方案 B：移动 collaborator 与 comment 权限测试

新增 `service_collaborators_test.go`，移动 3 个相关测试函数。共享 fixture 留在 `service_test.go`。

### 方案 C：只移动 collaborator 管理测试，不移动 comment 权限测试

优点是概念更窄；缺点是 comment 权限测试本质仍由 collaborator role 驱动，分开会降低 locality。

## 最终方案

采用方案 B。

理由：

- 三个测试都围绕 Document collaborator role 的权限语义。
- 变更只涉及测试文件移动，风险低。
- 与既有 `service_dlp_test.go`、`service_web_test.go`、`service_sources_test.go` 风格一致。

## 实施切片

1. 新增 `pkg/api/doccreation/service_collaborators_test.go`。
2. 移动 3 个 collaborator / comment 权限测试函数。
3. 添加最小 imports：`encoding/json`、`errors`、`testing`、`uuid`、`models`。
4. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/service_collaborators_test.go`
- 修改文件：`pkg/api/doccreation/service_test.go`

## 接口 / 数据结构变更

无。

## 兼容性

测试函数名保持不变，Go test 发现与执行行为保持不变。

## 回滚方案

如验证失败，将 3 个测试函数放回 `service_test.go` 并删除 `service_collaborators_test.go`。

## 验证方案

- `rg -n "CommentThreadsRespect|CollaboratorReadAndEditRoles|CollaboratorManagementOwnerOnly" pkg/api/doccreation/*test.go`
- `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_collaborators_test.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
