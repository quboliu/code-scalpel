# 01 需求分析

## 文档信息

- Task ID: 202606081214-unify-native-tool-use-loop
- 需求标题: 收敛 native tool-use 双循环（streaming / batch）为单一深模块
- 日期: 2026-06-08
- 负责人: utm（grilling 主持：Claude Code）
- 关联需求/工单: 架构深化候选 #4（improve-codebase-architecture 走查产出）；对标 ADR 0016 统一 Agent Harness

## 1. 需求背景

### 1.1 业务背景

CodeScalpel 的全站 agent 执行（Cody / Draw / Doc / code-agent）收敛到一套流式原生 tool-use 循环是 ADR 0016 的既定方向。`pkg/agent/loop.go` 是这套循环的核心实现。

### 1.2 触发原因

架构走查发现 `runStreamingNativeToolUse`（loop.go:674）与 `runNativeToolUse`（loop.go:930）是两份近 600 行的平行控制流，分派逻辑见 loop.go:434-440（`streaming > native(batch) > planner`）。

### 1.3 当前痛点

证据级现状（详见 02）：

- **漂移不对称，且生产路径是「功能更少」那一支**：生产 provider（DeepSeek 经 `OpenAICompatibleClient`、Anthropic）均实现流式，`SupportsStreaming()` 恒真 → 生产**永远走 streaming**；`runNativeToolUse`(batch) 仅在「支持 tool_use 但不支持流式」的假想 provider 下触发，今天无此 provider。
- 但 batch 路独有：deferred-tools/`tool_search` 元工具、extended thinking 配置、`PartitionToolCalls` 并发/串行分批、batch 级 `MaxPerMessageChars` 预算、`tool_use_summary` 事件；streaming 路独有：边到边执行工具 + delta 转发。
- **streaming 路潜在并发安全 bug**：对所有工具一律 `go runTool`（除 `useSkill`），**跳过 `PartitionToolCalls` 的并发安全分组**——标注「非并发安全」的工具在生产被并行执行。
- **测试面错位**：现有循环测试建在非流式 `ChatComplete` mock 上，覆盖的是几乎不跑的 batch 路。
- 任一共享逻辑（round 构建、stop-reason 处理、compaction）的修改都要落两遍，已多次 drift。

## 2. 目标与非目标

### 2.1 目标

- 把两条 native 循环收敛为**一个深模块**：单一循环体拥有全部共享逻辑，仅保留一个内部 seam `roundProducer`（「一个 round 怎么被驱动」），streaming / batch 为其两个 adapter。
- **生产 streaming 路径顺带获得**当前缺失的能力：正确的并发安全分批、batch 级预算、`tool_use_summary`、deferred-tools/`tool_search`、extended thinking。
- **顺手修复** streaming 的并发安全 bug（通过共享 `PartitionToolCalls` 路径自动消失）。
- 把测试面迁到深模块 interface 上：scripted `roundProducer` fake 为主，配 producer adapter 测试 + 新旧等价契约测试 + 真实端到端冒烟。

### 2.2 非目标

- **不动** `runPlannerBased`（loop.go:1504）——它是「不支持 tool_use」的 legacy 兜底，已正确 gate，不在本任务范围。
- 不做 ADR 0016 的其余切片（contextmanager 重做、Conversation/Message 持久化重构等）——本任务只收敛 native 双循环。
- 不收敛 Shape 3「streaming 唯一、batch 降级为缓冲 adapter」的激进路线（grilling 选定 Shape 1：保留两 producer、共享循环）。
- 不改对外 HTTP/SSE 事件契约（前端可观测事件序列保持等价）。

## 3. 用户故事（User Stories）

1. 作为**最终用户（命中 Cody/agent streaming 路）**，我希望我用的生产路径与维护路径是同一条，以便我能用上 deferred-tools/extended thinking/tool_use_summary，且非并发安全工具不被错误并行执行。
2. 作为**维护本循环的 dev-time agent / 工程师**，我希望 round 构建、stop-reason、compaction 等共享逻辑只有一处实现，以便一次修复处处生效、不再两边 drift。
3. 作为**为本循环写测试的人**，我希望能用一个 scripted `roundProducer` fake 确定性地驱动循环体全部分支，以便无需 mock 真实 LLM 即可测「循环逻辑对不对」。
4. 作为**做 cutover 的负责人**，我希望有一条新旧等价契约测试 + 能力对等表逐项核对，以便「对等了才删旧 streaming 函数」，杜绝退化。
5. 作为**接入非流式 tool-use provider 的未来开发者**，我希望 batch producer 仍作为合法 adapter 存在，以便那条路依旧能跑（虽今天无此 provider）。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 无（内部重构，不改用户交互）。
- 系统输入: LLM provider（`l.llm`，已是 port：`ChatCompletionProvider` / `StreamingChatCompletionProvider`）。
- 依赖输入: `contextWindowMgr` / `tokenTracker` / `store` / `events` / `registry` / `resultMgr`（均进程内注入）。

### 4.2 输出

- 接口输出: 不变——SSE 事件序列（text_delta / thinking_delta / tool_use_start / step_start / tool_result / session_done 等）保持对等。
- 数据输出: 会话/消息持久化不变（tool_use↔tool_result 配对硬约束保持）。
- 指标输出: Prometheus 指标标签统一（避免 `native_stream` / `native_loop` 两套语义漂移，详见 03）。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/agent`（loop.go 为主，新增 round producer seam 及两个 adapter；可能新增 `round.go` / `producer.go`）。
- `pkg/api/router.go`（`agentLLMAdapter`：补 streaming 的 `Thinking` 透传）。

### 5.2 涉及接口

- 新增内部 interface `roundProducer`（包内，非对外 HTTP 接口）。

### 5.3 涉及配置

- 无新增配置项；沿用 `FlagDeferredToolsEnabled` / `FlagThinkingMode` 等既有 feature flag。

### 5.4 涉及数据/存储

- 无 schema 变更。

### 5.5 涉及部署/运维

- 后端重新构建部署到 :3000 容器；无迁移、无停机要求。

## 6. 约束条件

- 技术约束: 不得切散 tool_use↔tool_result 配对（Anthropic 顺序约束，ADR 0016 硬约束）；streaming 的实时 UX（delta、tool_use_start）不得退化。
- 兼容性约束: 对外事件契约对等；`runPlannerBased` 不动。
- 安全/权限约束: tool scope / owner-scoped 写工具的 actor 注入（loop.go:429）逻辑保持不变。
- 工程纪律约束: 不丢功能、对等才 cutover（memory `feedback_no_function_loss_elegant_refactor`）；端到端走真实 deployed endpoint 验证（memory `feedback_verify_real_not_simulate`）。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 收敛时漏掉某项能力，生产 streaming 行为退化 | 高 | 中 | 能力对等表逐项核对 + 等价契约测试，对等才 cutover |
| 放弃边到边执行 → 多工具场景延迟回退 | 中 | 中 | 评估为边际（单工具≈0）；streaming UX（tool_use_start 实时）保留 |
| 事件序列细微变化导致前端解析异常 | 中 | 低 | 端到端真实冒烟核对事件序列；保持 emit 时机分工 |
| streaming token 统计从 assembler 累计与 batch 路不一致 | 中 | 低 | adapter 测试断言 Usage；契约测试比对 |
| 改动核心循环引入回归 | 高 | 中 | scripted fake 覆盖全分支 + 真实冒烟 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 单循环体 | 仅一份 native 循环体，streaming/batch 仅为 `roundProducer` adapter | US-2 |
| AC-2 | 能力对等 | 能力对等表全项在 streaming 路成立（batching/预算/summary/deferred/thinking） | US-1 |
| AC-3 | 并发安全 bug 修复 | 非并发安全工具在 streaming 下不再被并行执行（经共享 `PartitionToolCalls`） | US-1 |
| AC-4 | 测试面迁移 | scripted `roundProducer` fake 驱动循环体全分支；旧 batch-mock 循环测试改写而非并存 | US-3 |
| AC-5 | 等价契约 | 新旧等价契约测试通过；同一 provider 输出下 streaming/batch `Produce` 返回一致 | US-4 |
| AC-6 | 真实冒烟 | live stack 跑通一轮真实 agent 对话（工具真执行、答案返回、事件序列正常） | US-1 |
| AC-7 | planner 不动 | `runPlannerBased` 行为零变化 | US-5（边界） |

## 9. 结论

- 是否进入现状分析: 是（已完成，见 02）。
- 需确认事项: grilling 已定 Shape 1（薄 seam）+ 一次性收齐功能 + 四层测试策略，用户已认可。
- 是否存在阻塞: 无。
