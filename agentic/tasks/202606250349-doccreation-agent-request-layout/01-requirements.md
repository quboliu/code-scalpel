# 需求分析

## 背景

`pkg/api/doccreation` 正在按 Doc Workbench 的 Document / Plan / Proposal 链路做渐进式重构。前几轮已经把 Proposal context、markdown section、markdown diagram 等实现从大文件中拆出。本轮继续降低 `plans_generation.go` 的职责密度，把 Doc Agent request 装配逻辑移到更贴近 agent request 的 Module 文件。

## 目标

- 将 `prepareDocAgentRequest` 从 `plans_generation.go` 拆到独立文件。
- 保持 `GeneratePlan` 的外部 Interface、事务行为、Proposal 生成行为不变。
- 提高 Locality：agent request 的读取、验证、模板选择知识集中在 agent request Module 附近。

## 非目标

- 不改 `DocAgentRunner` Interface。
- 不改 Plan / Document / Proposal / Revision 数据模型。
- 不改 agent prompt 输入格式或 markdown patch 生成逻辑。
- 不新增 Seam；本切片只调整 Implementation 布局。

## 用户故事

1. 作为维护者，我希望 `plans_generation.go` 聚焦 Plan 执行和 Proposal 持久化，以便继续拆分事务逻辑时不被 agent request 装配干扰。
2. 作为重构执行者，我希望 Doc Agent request 的准备逻辑有明确文件位置，以便后续优化 agent 输入和模板绑定规则时更容易定位。
3. 作为测试维护者，我希望现有 `prepareDocAgentRequest` 测试继续覆盖同一行为，以便确认拆分没有改变业务结果。

## 输入输出

- 输入：当前 `doccreation` 代码、现有 `agent_request_test.go`、Doc Workbench 领域上下文和 ADR 0008。
- 输出：新的 agent request 布局文件、更新后的 `plans_generation.go`、验证记录和提交。

## 影响范围

- `pkg/api/doccreation/plans_generation.go`
- `pkg/api/doccreation/agent_request.go`
- `pkg/api/doccreation/agent_request_test.go`（只依赖现有测试，不改行为）

## 约束与风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 移动函数时遗漏 import | 编译失败 | `gofmt`、`go test`、`go build` 验证 |
| 误改 agent request 语义 | Doc Agent 使用错误上下文生成 Proposal | 函数原样移动，保留现有测试覆盖 bound template 行为 |
| 过度拆分造成浅 Module | 增加跳转成本 | 只拆职责明确的 agent request 装配，不新增 pass-through 函数 |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | `plans_generation.go` 不再承载 `prepareDocAgentRequest` 实现 | `rg` 显示函数定义在 `agent_request.go` |
| AC-2 | `GeneratePlan` 行为不变 | `go test -count=1 ./pkg/api/doccreation` 通过 |
| AC-3 | API/Agent 相关包仍可编译测试 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过 |
| AC-4 | Server 仍可构建 | `go build ./cmd/server` 通过 |
