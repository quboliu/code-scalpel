# 04 验证（Step 0b + 0c）

task: 202606030517-cody-conversation-memory

> 本切片为统一 Agent Harness Step 0b（contextmanager 纯函数 + 单测）与 0c（流式/非流式循环 store-backed）。0a 已 land（Conversation/Message models + ConversationStore）。本切片为加法、向后兼容，未触 docker / live。

## 验证范围与方式

- 只跑代码级验证（`go build` / `go test` / `go vet` / `gofmt`），**未跑 live**（约束要求绝不 docker/live）。
- live 症状级验证（Cody / Ask 多轮失忆已修）留主控在隔离栈做 frontend-verify 多轮验。

## 构建

- `go build ./...` → EXIT=0（全量，含 router.go 注入 contextmanager 闭包）。

## 单测

- `go test ./pkg/agent/contextmanager/...` → ok。
  - `EstimateTokens`：随内容增长、4:3 padding 高估、覆盖 text/tool_use/tool_result 三类块。
  - `ToLLMMessages`：往返保真（role + 块数 + tool_use input 字节级 + tool_result ref）；跳过坏行不中断；空 content。
  - `WindowToBudget`：
    - **核心不变量** `TestWindowToBudget_NeverSplitsToolPairing`：超预算窗口后无孤儿 tool_result、无丢失 result 的 tool_use。
    - `TruncatesAtGroupBoundary`：窗口后首条必是「fresh user turn」（不从 assistant tool_use 或悬空 tool_result 开头）。
    - `KeepsAllWhenUnderBudget` / `KeepsAtLeastMostRecentGroup`（单组超预算也整组保留，不返回空、不切散） / `Empty` / `Threshold`。
- `go test ./pkg/agent/... ./pkg/api/advisor/... ./pkg/api/agent/...` → 全 ok（agent / contextmanager / tools / drawtools），advisor/agent-api 无测文件。**既有 agent 测全绿 = 无回归**。

## 静态检查

- `go vet ./pkg/agent/... ./pkg/api/...` → EXIT=0。
- `gofmt -l`（触动文件）→ 干净。

## 不变量 / 回归保证（代码级论证）

- **不切散 tool 配对**：`groupTurns` 以「fresh user turn」为分组边界，tool_result carrier（user 角色但块全是 tool_result）不另起组 → assistant(tool_use) 与其 tool_result 必同组；窗口整组留/整组丢。
- **零回归 gating**：`beginConversationMemory` 三重 gate（store+闭包已注入 ∧ conversation_id 非空 ∧ user_id 可解析），任一不满足 → 返回 (nil,nil) 退回旧单轮。public advisor（无 conversation_id）/ skill-card（走 executeFreeFormFiltered，不经 RunAsk/Advisor 注入）/ planner 路径均不受影响。
- **加法**：仅新增 contextmanager 包、loop 注入字段 + helper、engine/router 透传，未删既有逻辑；AdvisorMessage 写入保留。

## 阻塞 / 偏离

- 无契约偏离。0a 的 `LoadHistory` 已返回 `[]agent.Message`，故 0c 循环内直接 `windowFn(loaded)`；`toLLMFn`（contextmanager.ToLLMMessages）仍按 C3 实现 + 单测，作为 raw `[]models.Message` 转换入口注入保留。
