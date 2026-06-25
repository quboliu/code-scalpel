# 需求分析

## 背景

`pkg/api/doccreation/agent_runner.go` 当前同时承载两类 Implementation：

- Doc Agent runner seam 与 `EngineDocAgentRunner` Adapter：负责加载产品 `Skill`、启动 agent engine session、等待 session 完成。
- Doc Agent input builder：负责把 Plan、Document、写作范式、选区编辑 intent 等拼装成 agent 输入和 LLM goal。

领域词表已明确：产品 `Skill` 是 agent 怎么跑的可执行配方；写作范式是方法论知识。`docAgentInput` 正是把写作范式方法论注入 `doc_creation_agent` 输入的关键实现。它和 Engine runner Adapter 是两个不同变化原因，放在同一个文件里降低 locality。

## 目标

- 新增 `pkg/api/doccreation/agent_input.go`。
- 将 `docAgentInput` 及其 helper 从 `agent_runner.go` 移入 `agent_input.go`。
- 保持 `DocAgentRunner` seam、`EngineDocAgentRunner` Adapter、Skill slug、engine 调用和生成行为不变。
- 保持所有函数名、可见性和测试 surface 不变。

## 非目标

- 不改 `DocAgentRequest`、`DocAgentResult` 或 `DocAgentRunner` Interface。
- 不改 `doc_creation_agent` / `doc_range_editor` Skill slug。
- 不改 prompt 文案、selection 输入、写作范式指导注入或 raw JSON 处理。
- 不调整 `GeneratePlan` 流程、proposal 保存逻辑或数据库结构。
- 不新增测试用例；本轮依赖既有 `agent_request_test.go` 与生成测试验证纯迁移等价性。

## 用户故事

作为维护 `doccreation` 的工程师，我希望 agent engine Adapter 和 agent input / prompt builder 分文件聚集，这样后续调整 Skill 执行、session 等待、prompt 注入或写作范式消费时，可以进入对应 Module，而不是在一个 400 多行文件中查找。

## 输入输出

- 输入：`pkg/api/doccreation/agent_runner.go` 中的 `docAgentInput`、`buildFullDocumentAgentGoal`、`fullDocumentAgentInstructions`、`buildParadigmMarkdownGoal`、`buildParadigmGuidance`、`joinGuidanceItems`、`styleProfileGuidance`、`rawJSONForAgentInput`。
- 输出：新增 `pkg/api/doccreation/agent_input.go` 承载上述 input builder implementation；`agent_runner.go` 收窄为 runner seam 与 Engine Adapter。

## 影响范围

- `pkg/api/doccreation/agent_runner.go`
- `pkg/api/doccreation/agent_input.go`
- 本任务目录下的流程文档

## 约束

- 必须先完成需求、现状和设计文档，再改代码。
- 必须保持现有 Interface 和行为不变。
- 必须通过 `doccreation` 包测试、更宽 API / agent 测试、server 构建和 diff 检查。

## 风险

- 移动 helper 后 import 未清理，导致编译失败。
- 误改 prompt 或 selection 文案，导致 agent 输出行为变化。
- 错误处理 raw JSON 导致 `agent_request_test.go` 失败。

## 验收标准

- `docAgentInput` 及其 helper 只位于 `agent_input.go`。
- `agent_runner.go` 不再包含 prompt / input builder helper。
- `go test -count=1 ./pkg/api/doccreation` 通过，覆盖 `agent_request_test.go` 与生成测试。
- 更宽测试、server 构建和 diff 检查通过。
