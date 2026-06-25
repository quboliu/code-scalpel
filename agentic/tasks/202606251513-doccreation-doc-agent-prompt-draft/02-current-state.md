# 02 现状分析

## 当前实现位置

- `pkg/api/doccreation/agent_input.go`
  - `docAgentInput` 初始化 `goal` / `instructions`。
  - `replace_range` 分支直接修改 `input["goal"]` 与 `input["instructions"]`。
  - 写作范式分支直接修改 `input["goal"]`，同时写 `input["document_template"]`。
  - 非选区分支再次读取 `input["goal"]` 并包装成整篇文档 prompt。
- `pkg/api/doccreation/agent_request_test.go`
  - 已覆盖写作范式注入和 rewrite 整篇文档 prompt。
  - 缺少 `replace_range` 与写作范式同时存在时的优先级测试。

## 关键路径

1. `EngineDocAgentRunner.RunDocCreation`
2. `docAgentInput(req)`
3. `replace_range` 选区 prompt
4. 写作范式 prompt
5. full-document prompt
6. `mustMarshalValue(...)` 后传给 agent engine

## 已知问题

- raw input map 同时是结构化数据容器和 prompt 草稿容器。
- `goal` / `instructions` 的同源更新靠分支手动维护。
- `replace_range` 的“不被模板/整篇包装覆盖”是隐含顺序规则，缺少直接测试。

## 上下游影响

- 上游：`DocAgentRequest`、Plan、Document、Template。
- 下游：agent skill input JSON、Proposal preview 生成。
- 本轮不触碰 agent runner、skill、HTTP route、DTO、数据库 schema、前端代码。

## 架构判断

`docAgentInput` 对外已经是单函数 Module，但内部 prompt 叠加规则偏浅：map mutation 暴露了过多顺序知识。`docAgentPromptDraft` 可以把 goal / instructions 放在同一个 Interface 下，提升 prompt 规则的 Locality，同时保留 `docAgentInput` 对结构化字段的装配职责。
