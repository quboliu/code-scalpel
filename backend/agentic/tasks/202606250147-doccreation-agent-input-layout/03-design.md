# 方案设计

## 候选方案

### 方案 A：保持现状

继续让 `agent_runner.go` 同时承载 runner Adapter 和 input builder。

优点：零改动。

缺点：两个不同变化原因混在同一文件；后续维护 session 等待与 prompt 注入时需要在同一厚文件中跳转。

### 方案 B：只拆出 input builder

新增 `agent_input.go`，移动：

- `docAgentInput`
- `buildFullDocumentAgentGoal`
- `fullDocumentAgentInstructions`
- `buildParadigmMarkdownGoal`
- `buildParadigmGuidance`
- `joinGuidanceItems`
- `styleProfileGuidance`
- `rawJSONForAgentInput`

保留 `DocAgentRunner` Interface、`EngineDocAgentRunner` 和 session 等待逻辑在 `agent_runner.go`。

优点：变更小，Interface 稳定；input / prompt / 写作范式消费集中，runner Adapter 更清晰。

缺点：`DocAgentRequest` 类型仍在 `agent_runner.go`，但它是 runner seam 的请求类型，本轮不拆第二层。

## 最终方案

采用方案 B。

本轮只移动 Implementation，不改变 Interface、不新增 seam、不调整 Adapter。`docAgentInput` 仍是 package-private 函数，测试 surface 不变。

## 实施切片

1. 创建任务文档。
2. 新增 `pkg/api/doccreation/agent_input.go`。
3. 从 `agent_runner.go` 移出 input builder 函数。
4. 清理两边 imports。
5. 运行 `gofmt`。
6. 用 `rg` 检查函数分布。
7. 运行测试、构建和 diff 检查。
8. 补齐验证与交付文档，提交并推送。

## 变更点

- 新增：`pkg/api/doccreation/agent_input.go`
- 修改：`pkg/api/doccreation/agent_runner.go`

## 接口与数据结构变更

无。

## 兼容性

兼容。Go package 内 package-private 函数可跨文件定义；`RunDocCreation` 仍调用同名 `docAgentInput`；测试仍引用同名 helper。

## 回滚方案

如验证失败，将 input builder 函数放回 `agent_runner.go`，删除 `agent_input.go`，重新运行验证。

## 验证方案

- `rg -n "func docAgentInput|func buildFullDocumentAgentGoal|func fullDocumentAgentInstructions|func buildParadigmMarkdownGoal|func buildParadigmGuidance|func joinGuidanceItems|func styleProfileGuidance|func rawJSONForAgentInput" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
