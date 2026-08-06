# 03 方案设计

## 文档信息

- Task ID: 202606081214-unify-native-tool-use-loop
- 需求标题: 收敛 native tool-use 双循环为单一深模块
- 日期: 2026-06-08
- 负责人: utm

> 本文档只记决策（接口/契约/seam 形状），不钉死文件路径与代码片段。架构词汇（Module / Interface / Seam / Adapter / Depth）按 improve-codebase-architecture 的 LANGUAGE.md。

## 1. 设计目标

- 把 native 双循环收敛成**一个深模块**（深 = 大量行为藏在小 interface 后），仅留一个**内部 seam** `roundProducer`。
- 生产 streaming 路径顺带获得全部缺失能力，并消除并发安全 bug。
- 测试面落到深模块 interface 上。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A 薄 seam，工具执行全共享 | 注入物只产出 assistant 响应 + stop reason；工具执行 100% 走共享 `PartitionToolCalls` 路 | seam 最小；streaming 自动获全部缺失功能；并发 bug 自动消失；测试面单一 | streaming 放弃「边到边执行工具」，多工具时边际延迟回退 | **是** |
| B seam 含工具执行 | 注入物既产响应也执行工具，保留边到边 | 保留延迟优化 | seam 更大；工具执行的分批/预算/summary 要抽共享 helper 给两 adapter 调；并发 bug 要单独修；更易再 drift | 否 |
| C streaming 唯一，batch 降级为缓冲 adapter | 判定非流式为假想 seam，只留一条流式循环 | 最彻底单路径 | 测试 mock 全要改流式；超出本次范围；与「保留 batch 合法 adapter」诉求冲突 | 否 |

## 3. 最终方案

### 3.1 方案说明（Shape A：薄 seam）

**深模块** = 单一 native 循环体（暂名 `runNativeLoop`），拥有全部共享逻辑：memory 起始、tool scope、recall、for-round、compaction（含 legacy 预算检查并轨）、prompt 构建、调 `Produce`、追加 assistant 消息 + persist、stop-reason switch、deferred-tools/`tool_search` 处理、`PartitionToolCalls` + 工具执行 + 结果预算 + `tool_use_summary`、max_tokens 恢复、收尾。

**内部 seam** = `roundProducer`，只负责「产出一整轮 assistant 响应」：

```go
// roundProducer 产出一个 assistant 回合。streaming adapter 在装配时把
// text_delta/thinking_delta/tool_use_start 作为副作用转发给 events；batch
// adapter 直接调 ChatComplete。两者都返回「完整」assistant content（含全部
// tool_use 块）后才返回。
type roundProducer interface {
    Produce(ctx context.Context, sessionID uuid.UUID, req ChatCompletionRequest) (roundResult, error)
}

type roundResult struct {
    Content    []ContentBlock // text + tool_use 块
    StopReason StopReason
    Usage      TokenUsage     // 本轮 prompt/completion tokens
}
```

**两个真 adapter**：
- `streamingProducer`：开流、转发 delta/tool_use_start、`StreamAssembler` 装配、从 assembler 累计 token。
- `batchProducer`：单次 `ChatComplete`。

**事件分工（关键 seam 纪律）**：producer 管「生成阶段」事件（text_delta / thinking_delta / tool_use_start）；循环体管「工具阶段」事件（step_start / tool_use / step_complete / tool_result / tool_use_summary）。

### 3.2 选择理由

- deletion test：删 `roundProducer` seam，则「流式 vs 批量」差异在循环体里重现 → seam 挣得其存在（真 seam：2 真 adapter + 1 测试 fake）。
- streaming UX **不丢**：tool_use_start 与 delta 仍在生成阶段实时转发；只丢「工具在流尾未结束时并行起跑」的边际延迟（单工具≈0）。
- 工具执行全共享 → streaming 自动获得正确并发安全分批（bug 消失）+ 预算 + summary，且 deferred-tools/thinking 因落在循环体而两 producer 自动皆有。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 抽出 `roundProducer` interface + `roundResult`，实现 `batchProducer`（封装现 `runNativeToolUse` 的 LLM 调用部分） | AFK | — | US-2 | 编译通过；batchProducer 单测对 provider fake |
| S-2 | 抽出共享循环体 `runNativeLoop`，batch 路改为「`runNativeLoop` + batchProducer」，行为对等 | HITL | S-1 | US-2 | 现 batch 路测试改写到 `runNativeLoop` + scripted fake，全绿 |
| S-3 | 实现 `streamingProducer`（移植流装配 + delta 转发 + token 累计），streaming 路改为「`runNativeLoop` + streamingProducer」 | HITL | S-2 | US-1,US-3 | streamingProducer adapter 测试；新旧等价契约测试 |
| S-4 | 补 streaming 缺失能力（经共享循环体自动获得 batching/预算/summary/deferred；修 assembler 顺序 + circuit-breaker break；Thinking 端到端透传经核查为 dormant 特性，剔出本范围） | AFK | S-3 | US-1 | 能力对等表逐项核对；契约测试 |
| S-5 | 指标标签统一（`native_stream`/`native_loop` 收敛为单一标签维度）；删旧 `runStreamingNativeToolUse` | AFK | S-4 | US-2 | 对等后删除；构建 + 全测试 |
| S-6 | 真实 deployed endpoint 端到端冒烟 | HITL | S-5 | US-1 | live stack 跑通真实 agent 对话，核对事件序列 |

> 切片顺序保证「先 batch（可确定性测）跑通共享循环体，再把 streaming 嫁接上来」，每步都有对等验证；S-5「对等了才删旧 streaming」。

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | 新增 `roundProducer` interface + `roundResult` + 两 adapter；新增共享 `runNativeLoop` | seam 收敛 |
| 代码 | 删除 `runStreamingNativeToolUse`，`runNativeToolUse` 收敛为 `runNativeLoop`+batchProducer 的薄封装或直接并入 | 对等后执行 |
| 代码 | streaming 工具执行改走共享 `PartitionToolCalls` | 修并发安全 bug |
| 代码 | `StreamAssembler` 增 `order` 切片，`Result()` 按到达序输出 tool_use | 修 map 迭代非确定序（破坏分批与等价契约） |
| 指标 | 统一 LLM 调用指标标签为单一 `native`（取代 `native_stream`/`native_loop`） | 消除漂移；streaming 现也记录 duration |
| 接口（不做） | ~~`router.go` 补 Thinking 透传~~ | **实测推翻**：`ChatComplete` 与 `ChatCompleteStream` 在 adapter 层都未透传 Thinking，`generationruntime.ChatCompletionRequest` 无 Thinking 字段——extended thinking 在两路都是 dormant 未接线特性。循环体仍统一设 `req.Thinking`（前向正确、零代价），但端到端 provider 接线属独立特性，**超出本任务范围，记为 follow-up** |
| 测试 | 新增 scripted `roundProducer` fake；改写循环体测试；新增等价契约测试 | replace 不 layer |
| 文档 | 04/05 + commands.md | 闭环 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 对外 HTTP/SSE 接口：**无变更**，事件序列对等。
- 包内新增 `roundProducer`（见 3.1）。

### 6.2 数据结构变更

- 新增 `roundResult`（包内，见 3.1）。无 DB schema 变更。

### 6.3 配置变更

- 无；沿用 `FlagDeferredToolsEnabled` / `FlagThinkingMode`。

## 7. 兼容性影响

- 向后兼容: 对外行为对等；`runPlannerBased` 不动。
- 前端兼容: 事件序列保持，前端无需改。
- 数据兼容: 无 schema 变更；tool_use↔tool_result 配对硬约束保持。
- 部署兼容: 普通后端重建，无迁移。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 收敛漏功能致 streaming 退化 | 高 | 能力对等表 + 等价契约测试，对等才 cutover | 契约测试结果 |
| 事件序列细微变化 | 中 | 真实冒烟核对；保持 emit 分工 | 前端 console / SSE 流 |
| 多工具延迟回退 | 中 | 评估边际；保留 tool_use_start 实时 | agent 回合时延指标 |
| token 统计不一致 | 中 | adapter 测断言 Usage + 契约比对 | UpdateTokenMetrics |
| 核心循环回归 | 高 | scripted fake 全分支 + 真实冒烟 | 全测试 + live |

## 9. 回滚方案

### 9.1 回滚条件

- 真实冒烟发现事件序列异常 / 工具不执行 / 答案缺失；或等价契约测试无法通过。

### 9.2 回滚步骤

1. 本任务在独立 commit 链推进，回滚 = `git revert` 相关 commit。
2. 因切片顺序为「先并行存在、对等后才删旧 streaming」（S-5 才删），S-5 之前任一阶段回滚都不丢旧路径。
3. 重建后端部署到 :3000。

### 9.3 回滚影响

- 回到双循环现状，无数据影响。

## 10. 验证方案

### 10.1 构建验证

- `go build ./...` / `go vet ./pkg/agent/...`。

### 10.2 测试验证

- 四层：scripted `roundProducer` fake 测循环体全分支；streaming/batch adapter 测 provider 装配；新旧等价契约测试；旧 batch-mock 测试改写迁移（不并存）。

### 10.3 冒烟验证

- 真实 deployed endpoint（:3000 live stack）跑一轮真实 agent 对话：工具真执行、答案返回、SSE 事件序列正常。绝不用模拟数据替代（memory `feedback_verify_real_not_simulate`）。

### 10.4 监控观察点

- LLM 调用指标（成功/时延）、token 指标、agent session 成功率。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 `pkg/agent` native 双循环 + `router.go` 的 Thinking 透传 + 指标标签；不动 planner，不做 ADR 0016 其余切片。
- 需补充事项: 实施档位拟派 codex（fast + gpt-5.5 xhigh，memory `feedback_codex_fast_gpt55_high`），Claude 把关 review 与对等核对；或由 Claude 直接实施——待用户定。
