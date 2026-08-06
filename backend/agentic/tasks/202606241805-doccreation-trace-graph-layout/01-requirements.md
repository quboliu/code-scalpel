# 需求分析

## 背景

`pkg/api/doccreation/service.go` 仍承担过多文档创作职责，其中 Proposal 的 trace graph 查询、历史步骤合成、持久化补写与 JSON 辅助函数混在 Document / Plan / Proposal / Revision 等主流程之间，降低阅读 locality。

## 目标

- 将 Proposal Trace Graph 相关实现从 `service.go` 拆到独立文件。
- 保持现有 `Service.GetProposalTrace` 方法签名、handler 调用、DTO、数据库读写语义不变。
- 保持 `marshalTraceJSON` 等包内辅助函数可被 DLP 与 web search 现有代码复用。
- 降低 `service.go` 文件体积，提升后续重构时的定位效率。

## 非目标

- 不调整数据库结构、模型字段或 migration。
- 不调整 trace graph 的事件/边生成语义。
- 不引入新的 interface、adapter 或抽象层。
- 不处理 Dependabot / GitHub 安全告警。

## 用户故事

作为后续维护 doccreation 的工程师，我希望 Proposal trace graph 逻辑集中在一个命名明确的文件里，这样排查 trace 展示、历史 agent_steps 兼容和审计图持久化时，不需要在 `service.go` 的大文件中反复定位。

## 输入输出

- 输入：现有 `pkg/api/doccreation/service.go` 中 Proposal Trace Graph 函数块。
- 输出：新增 `pkg/api/doccreation/trace.go`，原有函数移动到该文件；外部行为不变。

## 影响范围

- 后端包：`pkg/api/doccreation`。
- 直接调用：`handler.GetProposalTrace` 仍调用 `Service.GetProposalTrace`。
- 复用点：`dlp_adapter.go`、`web_search.go` 仍可调用包内 `marshalTraceJSON`。
- 测试：继续使用现有 `TestGetProposalTrace...` 覆盖行为。

## 约束

- 先文档、后改代码。
- 只做文件布局级调整，不混入业务重构。
- 所有落盘文档使用新加坡中文。
- 命令执行记录写入 `commands.md`。

## 风险

- 新文件 imports 遗漏会导致编译失败。
- `marshalTraceJSON` 虽随 trace 文件移动，但仍是包内通用 helper，需确认其他文件可见。
- 若移动范围不完整，可能造成 trace 合成函数散落两处，反而降低 locality。

## 验收标准

- `service.go` 不再包含 Proposal Trace Graph 主实现函数块。
- `trace.go` 包含 `GetProposalTrace`、trace graph 查询/合成/持久化与 JSON helper。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
