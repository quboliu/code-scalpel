# 02 现状分析

## 文档信息

- Task ID: 202606240912-split-router-agent-runtime-builder
- 需求标题: 拆分 Router 中的 Agent runtime 装配责任
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/router.go` 的 `registerV1Routes`
- Provider builder: `pkg/api/provider_builder.go`
- Agent runtime: `pkg/agent`
- Routine: `pkg/routine`、`pkg/api/routine`
- Surface 注入: Draw/Cody/Doc/QA

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/router.go` | 目前内嵌 Agent runtime 长装配块 | 是 |
| `pkg/api/provider_builder.go` | 已拆出的 provider registry builder | 否 |
| `pkg/api/agent_llm_adapter.go` | generation-agent adapter | 否 |
| `pkg/api/drawchat/service.go` | Draw surface 注入 `WithAgentEngine` | 否 |
| `pkg/api/doccreation/service.go` | Doc Workbench 注入 `WithDocAgentRunner` | 否 |
| `pkg/api/graph/unified_qa.go` | QA 注入 `SetUnifiedQARunner` | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
registerV1Routes
  -> 创建 graph/files/diagram/doc/memory 等服务
  -> 创建并注册普通 HTTP handlers
  -> if neo4jClient != nil:
       buildProviderRegistry
       NewToolRegistry + 注册 graph/generation/draw/platform/routine/hybrid tools
       NewEngineWithRegistry
       设置 memory / conversation / compactor
       注入 Draw / Doc / Agent / Cody / Routine / QA
  -> 注册 render proxy
```

### 2.2 关键调用说明

- provider registry 已在 R4 独立为 builder。
- runtime block 仍由 router 直接创建 `agent.Engine`、`ToolRegistry`、`ConversationStore`、`Compactor`。
- Routine scheduler 通过 `r.routineScheduler` 被 `StartBackgroundTasks` 启动。
- Graph QA 通过 `graphService.SetUnifiedQARunner(agentEngine, convStore)` 切入统一 loop。

## 3. 当前实现机制

### 3.1 功能行为

- 只有 `r.neo4jClient != nil` 且 provider registry 非空时，才启用 unified agent runtime。
- DrawChat service 在 runtime 可用时注入 engine。
- Doc Workbench 在 runtime 可用时注入 `EngineDocAgentRunner`。
- Cody handler 与 agent handler 在 runtime 可用时注册。
- Routine handler、scheduler 与 routine management tools 在 runtime 可用时注册。
- QA hybrid retrieve tool 和 unified QA runner 在 runtime 可用时注册。

### 3.2 关键逻辑

- `readOnlyDefault` 依据当前 ToolRegistry 列表计算 Routine 默认只读工具集。
- Routine 管理工具是在 engine 构造后注册到交互 Cody 的 registry，Run 面按只读 allowlist 排除写工具。
- QA hybrid retriever 即使 embedding provider 不可用，也会构建 keyword + graph 降级路径。

### 3.3 已有保护/约束

- provider registry 要求 tool_use provider。
- `contextmanager` 负责 window / compaction / boundary replay。
- Routine 的无人值守安全模型已有 ADR 0017 约束。

## 4. 已知问题

- router 主流程仍包含约 170 行 Agent Harness 装配细节。
- `fileTreeAdapter` 仍位于 router 文件顶部，只服务 graph tools。
- 新增 agent surface 或 tool 时仍容易改到 router 主流程。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `pkg/api`
- `pkg/agent`
- `pkg/agent/tools`
- `pkg/routine`
- `pkg/rag`

### 5.2 相关接口

- 外部 HTTP/API 无变更。

### 5.3 相关配置

- `GenerationConfig`
- `AgentConfig`
- `EmbeddingConfig`

### 5.4 相关表结构 / 存储结构

- 无变更。

## 6. 上下游影响

### 6.1 上游依赖

- `registerV1Routes` 已经创建好的 services：files、diagram set、drawchat、doccreation、graph、memory。
- R4 provider builder。

### 6.2 下游影响

- Agent HTTP routes。
- Cody routes。
- Routine routes and scheduler。
- Draw / Doc / QA surface runtime 注入。

## 7. 现状结论

- 当前方案是否满足需求: 运行行为满足，但 router composition root 仍过厚。
- 主要缺口: Agent runtime 装配没有独立 Module，Locality 差。
- 后续设计重点: 把装配集中到同 package builder，保持 route registration 行为不变。
