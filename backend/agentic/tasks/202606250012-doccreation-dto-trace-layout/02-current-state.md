# 现状分析：trace DTO 布局

## 当前实现位置

`pkg/api/doccreation/dto.go` 当前包含大量 mapper：

- document / revision mapper。
- space publish mapper。
- diagram asset mapper。
- proposal / plan / preset mapper。
- collaborator / comment mapper。
- trace mapper：`toTraceSessionResponse`、`toTraceStepResponse`、`toTraceEventResponse`、`toTraceEdgeResponse`。
- DLP / web / template / distill mapper。
- 通用 helper：`rawOrDefault`、`uuidString`、`formatTime`、`timeString`。

`pkg/api/doccreation/dto_responses.go` 当前包含大量响应类型，其中 trace 相关为：

- `DocCreationTraceSessionResponse`
- `DocCreationTraceStepResponse`
- `DocCreationTraceEventResponse`
- `DocCreationTraceEdgeResponse`
- `ProposalTraceResponse`

## 领域约束

Trace 是 doc creation 中 agent 执行过程的可观测输出，`service_trace_test.go` 已覆盖 proposal trace 返回 session、steps、events、edges、evidence refs 等行为。DTO 布局不能改变这些响应字段。

## 关键路径

`GetProposalTrace` 等 service 路径组装 trace 数据后，通过 trace mapper 转成 response；handler 返回这些 response 类型给前端。调用方依赖类型名和 JSON tag，而不是文件位置。

## 已有测试

`pkg/api/doccreation/service_trace_test.go` 已覆盖：

- 返回 owned session steps。
- 无 session 时返回 empty steps。
- 返回 persisted graph events。

`dto_test.go` 也覆盖了部分通用 DTO mapper 行为。包测试足以兜住本次纯移动的编译和关键行为。

## 当前问题

从 Module 角度看，DTO 文件的 Interface 是 package 内类型和 mapper，但 Implementation 过度聚合。Trace 类型在 `dto_responses.go`，trace mapper 在 `dto.go`，两边都被其他业务 DTO 淹没，Locality 不足。删除测试看，这些 trace DTO 并不是浅 helper，而是 trace 响应 contract 的集中表达，拆出能让维护者更快定位。

## 上下游影响

本次只改变 package 内文件布局，不改变 HTTP handler、请求响应结构、数据库结构或 trace 业务流程。上下游行为应保持不变。
