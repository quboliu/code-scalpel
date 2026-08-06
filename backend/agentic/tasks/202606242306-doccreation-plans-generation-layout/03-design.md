# 方案设计

## 候选方案

### 方案 A：保持现状

继续把 generation 行为留在 `plans.go`。优点是零改动；缺点是文件继续混杂 Plan lifecycle 与 Proposal generation。

### 方案 B：移动 `GeneratePlan` 和 `prepareDocAgentRequest`

新增 `plans_generation.go`，移动两个 generation 相关方法，不改逻辑。

### 方案 C：同时拆分 patch assembly / auto apply helper

优点是能进一步降低 `GeneratePlan` 长度；缺点是会开始改变内部函数结构，增加行为回归风险。本切片先做文件级 locality 收敛。

## 最终方案

采用方案 B。

理由：

- `prepareDocAgentRequest` 只服务 Doc Agent generation path。
- `GeneratePlan` 是完整 Proposal generation 行为块，移动边界清晰。
- 不改变 Service Interface，风险低。
- 与已有 `service_generation_test.go` 对齐。

## 实施切片

1. 新增 `pkg/api/doccreation/plans_generation.go`。
2. 从 `plans.go` 移动 `prepareDocAgentRequest` 与 `GeneratePlan`。
3. 调整 imports：新文件包含 `context`、`errors`、`strings`、`time`、`uuid`、`gorm`、`models`；`plans.go` 移除不再使用的 imports。
4. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/plans_generation.go`
- 修改文件：`pkg/api/doccreation/plans.go`

## 接口 / 数据结构变更

无。

## 兼容性

`GeneratePlan` 与 `prepareDocAgentRequest` 的方法名、签名和行为保持不变。handler、tests、agent runner adapter 均无需改动。

## 回滚方案

如验证失败，将两个方法放回 `plans.go` 并删除 `plans_generation.go`。

## 验证方案

- `rg -n "func \\(s \\*Service\\) (prepareDocAgentRequest|GeneratePlan)" pkg/api/doccreation/*.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
