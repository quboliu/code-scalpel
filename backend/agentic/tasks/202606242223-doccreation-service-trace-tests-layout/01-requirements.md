# 需求分析

## 背景

`service_test.go` 已拆出 DLP、web、source、collaborator、Preset、Export to Space、diagram asset、generation 等测试簇，但仍包含 Proposal trace 相关服务测试。生产 implementation 已有 `trace.go` 与 `handler_proposals.go`，测试布局仍落在综合测试文件里。

## 目标

- 将 Proposal trace 相关服务测试从 `service_test.go` 拆入 `service_trace_test.go`。
- 保持测试函数名、断言和 fixture 使用方式不变。
- 继续降低 `service_test.go` 的体积和职责混杂度。

## 非目标

- 不修改 Proposal trace production implementation。
- 不调整 `GetProposalTrace` Interface。
- 不修改 trace DTO、handler、AgentTraceEvent / AgentTraceEdge 数据结构。
- 不移动 Proposal apply 测试。

## 用户故事

作为维护者，我希望修改 Proposal trace graph 生成或读取逻辑时，可以直接打开 `service_trace_test.go` 找到服务级测试。

作为后续重构执行者，我希望 trace 测试与 Proposal apply 测试分开，避免不同语义的 Proposal 行为混在同一个综合测试文件里。

## 输入输出

- 输入：
  - `TestGetProposalTraceReturnsOwnedSessionSteps`
  - `TestGetProposalTraceWithoutSessionReturnsEmptySteps`
  - `TestGetProposalTraceReturnsPersistedGraphEvents`
- 输出：新增 `pkg/api/doccreation/service_trace_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_trace_test.go`

## 约束

- 只移动测试，不改 production Interface 或 implementation。
- 保留共享 `seedDocCreationProposalFixture` 在 `service_test.go`。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新测试文件 import 不完整会导致编译失败。
- 如果误移 Proposal apply 测试，会扩大本切片范围。

## 验收标准

- `service_trace_test.go` 包含上述 3 个测试。
- `service_test.go` 不再包含这 3 个 trace 测试函数。
- 验证命令通过。
