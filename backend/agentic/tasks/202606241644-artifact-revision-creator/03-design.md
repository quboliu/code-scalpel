# 方案设计

## 候选方案

### 方案 A：新增 production adapter 包装 generation service

优点：adapter 命名可以完全使用 artifact 语言。

缺点：`generation.Service` 已经有符合 artifact 需求的方法，额外 adapter 只是 pass-through，deletion test 不通过。

### 方案 B：在 artifact module 定义窄 interface，由 generation service 直接满足

优点：改动小，interface 表达 artifact service 真正需要的能力；测试可以用 fake adapter；不增加无意义生产 pass-through。

缺点：interface 方法名沿用现有 `CreateRevisionRunFromArtifact`，仍带有部分 generation 历史命名。

## 最终方案

采用方案 B。

在 artifact module 内定义：

```go
type RevisionRunCreator interface {
    CreateRevisionRunFromArtifact(artifactID, userID uuid.UUID, comment string) (*models.GenerationRun, error)
}
```

`artifact.Service` 字段从 `generationService *generation.Service` 改为 `revisionCreator RevisionRunCreator`。

`generation.Service` 不需要改动，因为它已经实现该 interface。

## 实施切片

1. 修改 `artifact.Service` 字段和 constructor 参数名。
2. `CreateRevisionRun` 改为调用 `revisionCreator`。
3. 新增 `ErrArtifactRevisionUnavailable`，让缺依赖错误有稳定 sentinel。
4. router 保持传入 `generationService`，仅语义从 concrete 变为 interface。
5. 在 artifact API 测试中补 fake revision creator，覆盖成功转发与缺依赖错误。

## 接口与数据结构变更

- `artifact.NewService` 第二个参数从 `*generation.Service` 改为 `RevisionRunCreator`。
- 数据库 schema、HTTP route、响应结构不变。

## 兼容性

- `NewService(db, nil, nil)` 调用保持可编译。
- router 真实运行路径保持不变：仍由同一个 `generationService` 执行 revision 创建。

## 回滚方案

- 将 `artifact.Service` 字段改回 `*generation.Service`。
- 删除 `RevisionRunCreator` 和新增测试。

## 验证方案

- `go test -count=1 ./pkg/api/artifact`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
- 用 `rg` 检查 `pkg/api/artifact/service.go` 不再 import `pkg/api/generation`。
