# 现状分析

## 当前实现位置

- `agent_runner.go` 共有 437 行，是当前 `doccreation` 中较厚的生产代码文件之一。
- 文件前半段定义 `DocAgentRunner` Interface、`DocAgentRequest`、`DocAgentResult`、`EngineDocAgentRunner` 和 session 等待逻辑。
- 文件后半段从 `docAgentInput` 开始，负责构造 agent 输入、完整文档 goal、选区编辑 goal、写作范式指导和 raw JSON 输入。
- `agent_request_test.go` 已覆盖 `docAgentInput` 的写作范式注入、完整文档 goal、绑定范式 fallback 等行为。
- `plans_generation.go` 负责准备 `DocAgentRequest` 并调用 `s.docAgentRunner.RunDocCreation`。

## 关键路径

1. `GeneratePlan` 在配置了 runner 时调用 `prepareDocAgentRequest`。
2. `EngineDocAgentRunner.RunDocCreation` 通过 `docAgentInput(req)` 生成 agent 输入。
3. Runner 根据 operation type 选择 `doc_creation_agent` 或 `doc_range_editor`。
4. Runner 调用 agent engine，等待 session 成功并返回 proposal preview。

## 领域约定

`CONTEXT.md` 与 ADR 0011 明确：

- 产品 `Skill` 是 agent 怎么跑的可执行配方。
- 写作范式是“这类文章好在哪”的方法论知识。
- `doc_creation_agent` 这类生成 Skill 在写 / 改文章时读取范式作为指导。

## 当前问题

`agent_runner.go` 的 Interface 表面是 Doc Agent runner，但 Implementation 同时包含 engine Adapter 与 input / prompt builder。按 deletion test，如果删除 input builder，复杂度不会消失，而会回到 `agent_request_test.go`、`RunDocCreation` 和生成链路；它承担了真实行为，值得成为单独 Module。拆出后：

- `agent_runner.go` 保持 runner seam 与 Adapter locality。
- `agent_input.go` 集中 prompt / input / 写作范式消费 locality。

## 上下游影响

- 上游 `plans_generation.go` 不需要变化。
- 下游 agent engine 调用不需要变化。
- 测试仍通过现有 `agent_request_test.go`、`service_generation_test.go` 和更宽 API / agent 测试验证。
