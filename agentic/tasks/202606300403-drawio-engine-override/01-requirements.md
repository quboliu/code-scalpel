# 01 需求分析

## 文档信息

- Task ID: 202606300403-drawio-engine-override
- 需求标题: DrawAgent 会话引擎强制覆盖工具参数
- 日期: 2026-06-30
- 负责人: Codex
- 关联需求/工单: Phase 1 drawio via IR 联合验收缺陷

## 1. 需求背景

Phase 1 将 drawio 生成切换到 Semantic IR 管线后，真实 SSE 验收发现 drawio 会话失败为 `missing_mxfile`。外层 DrawAgent ReAct LLM 在会话 engine 为 `drawio` 时，仍调用 `retrieve_diagram_template` 与 `generate_diagram_source` 并传入 `engine:"mermaid"`，工具因此走 Mermaid 分支产出 Mermaid 源码，后续 `emitSourceFromToolResult` 按会话 engine `drawio` 校验，最终报缺少 `<mxfile>`。

## 2. 目标与非目标

### 2.1 目标

- 将 `DrawChatParams.Engine` 作为服务端可信会话引擎传入 AgentLoop，并传递到工具 `Execute(ctx, args)`。
- `generate_diagram_source`、`modify_diagram_source`、`retrieve_diagram_template` 在存在强制会话引擎时覆盖 LLM 传入的 `engine` 参数。
- 对 drawio 会话，即使 LLM 工具参数传 `mermaid`，生成/修改工具也必须进入 drawio IR 管线并返回 drawio mxXML。
- 在 `cheatDrawioIR` 中明确要求工具调用 engine 始终为 `drawio`，降低 LLM 漂移。

### 2.2 非目标

- 不改 SSE 协议与前端。
- 不部署、不推送、不合并。
- 不重构 DrawAgent 整体工具协议。
- 不修复 Phase 1 其它未提交改动中的非本缺陷问题。

## 3. 用户故事

1. 作为选择 drawio 引擎的用户，我希望 AI 不会擅自改用 mermaid，以便画布总是收到 drawio 可渲染源码。
2. 作为 DrawAgent 维护者，我希望会话引擎由服务端强制传递，以便 LLM 工具参数漂移不会破坏系统不变量。
3. 作为验收人员，我希望有确定性测试覆盖“LLM 传错 engine”的场景，以便后续修改不会回归。

## 4. 输入与输出

### 4.1 输入

- 用户输入: drawio chat 请求与自然语言绘图诉求。
- 系统输入: `DrawChatParams.Engine`、DrawAgent 允许工具列表、LLM tool_use 参数。
- 依赖输入: drawio IR LLM 返回的 Semantic IR JSON。

### 4.2 输出

- 工具输出: `{engine:"drawio", source:"<mxfile...>", ir:"..."}`。
- 验证输出: `go build` 与指定 `go test` 通过。
- 文档输出: 本任务 5 份文档与 `commands.md`。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/agent`: DrawChat 启动参数、AgentLoop ctx 注入。
- `pkg/agent/tools/drawtools`: 三个 diagram tool 的 engine 解析、drawio prompt、回归测试。

### 5.2 涉及接口

- 无外部 HTTP/SSE 协议变更。
- 内部 `options["engine"]` 增加为 DrawChat loop 的服务端可信参数。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 无数据库 schema 或数据迁移。

### 5.5 涉及部署/运维

- 无部署脚本或运行环境变更。

## 6. 约束条件

- 必须只在当前仓库与当前分支 `feat/studio-nodes` 工作。
- 不 push、不 merge、不 deploy。
- 不回退已有未提交 Phase 1 改动。
- 强制覆盖对其它引擎必须是 no-op：会话 engine 是 mermaid 时，工具仍应使用 mermaid。
- 工具 Validate 与 Execute 行为要一致，不能让错误 engine 在 Validate 阶段提前失败或绕过强制值。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| ctx 只覆盖 Execute，Validate 仍按 LLM 参数校验 | 错误参数可能提前失败 | 中 | 工具 Validate 也读取同一强制 engine helper |
| 强制机制误影响非 DrawChat 场景 | 其它 agent tool 行为异常 | 低 | 仅当 `options["surface"]=="draw"` 且 engine 合法时注入 |
| dispatcher 与 legacy executor 路径 ctx 不一致 | 某些执行路径仍未强制 | 中 | 在 `RunFreeForm` 顶部注入 ctx，覆盖 dispatcher 与 executor 共用入口 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | drawio 会话强制覆盖生成工具 engine | ctx 中 forced engine 为 drawio、args.engine 为 mermaid 时，`generate_diagram_source` 返回 `<mxfile` | US-1/US-2 |
| AC-2 | drawio 会话强制覆盖修改工具 engine | ctx 中 forced engine 为 drawio、args.engine 为 mermaid 时，`modify_diagram_source` 返回 `<mxfile` | US-1/US-2 |
| AC-3 | 模板检索使用会话 engine | ctx 中 forced engine 为 drawio 时，`retrieve_diagram_template` 传给 search 的 Engine 为 drawio | US-2 |
| AC-4 | 构建与指定测试通过 | `go build ./...` 与指定 `go test` 命令通过 | US-3 |
| AC-5 | prompt 有防御性约束 | `cheatDrawioIR` 明确要求三类工具 engine 始终为 drawio | US-2 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，用户已明确缺陷、修复方向和验证要求。
- 是否存在阻塞: 暂无。
