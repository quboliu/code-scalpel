# 交付总结与闭环

## Task ID
202603252300-agent-observability-metrics

## 变更说明

### 改了什���

为 Agent 子系统增加完整的可观测性支持，覆盖 Token 追踪、Prometheus 指标、DB 聚合、API 端点和前端可视化。

### 变更文件清单

**后端 — 模型扩展：**
- `internal/models/agent_session.go` — 新增 5 个聚合字段（TotalDurationMs, TotalToolCalls, TotalToolErrors, TotalPromptTokens, TotalCompletionTokens）
- `internal/models/agent_step.go` — 新增 PromptTokens, CompletionTokens 字段

**后端 — Agent 类型与引擎：**
- `pkg/agent/types.go` — CompletionResult 新增 Token 字段；SessionResult/StepResult 扩展
- `pkg/agent/engine.go` — 4 个执行方法增加 Prometheus 埋点（session 级别）；executeToolStep 增加 tool 级别埋点
- `pkg/agent/planner.go` — LLM 调用增加 duration + token 追踪
- `pkg/agent/synthesizer.go` — LLM 调用增加 duration + token 追踪
- `pkg/agent/session.go` — SetSuccess/SetFailed 自动聚合 step 指标到 session

**后端 — Prometheus 指标：**
- `pkg/metrics/metrics.go` — 新增 Agent 子系统（9 个指标：sessions_total, session_duration, sessions_in_progress, tool_calls_total, tool_call_duration, tool_errors_total, llm_calls_total, llm_call_duration, tokens_consumed_total）

**后端 — API 层：**
- `pkg/api/router.go` — agentLLMAdapter 传递 Token 数据（之前被丢弃）
- `pkg/api/observability/dto.go` — 新增 SummaryResponse, AgentResponse 及相关 DTO
- `pkg/api/observability/service.go` — 新增 GetSummary(), GetAgent(), collectAgentData(), collectToolCallStats(), collectWorkflowPatterns()
- `pkg/api/observability/handler.go` — 新增 /summary, /agent 端点

**前端：**
- `web/app/src/lib/api.ts` — 新增 TS 类型和 API 方法
- `web/app/src/lib/i18n.tsx` — 新增 Agent 观测相关中英文 i18n key
- `web/app/src/app/(dashboard)/tasks/layout.tsx` — Tab 列表增加 "Agent 会话"
- `web/app/src/app/(dashboard)/tasks/page.tsx` — 总览页重构为 4 区块布局，调用轻量 /summary API
- `web/app/src/app/(dashboard)/tasks/agent/page.tsx` — 新增 Agent 会话 Tab 页面

**测试：**
- `pkg/agent/engine_recovery_test.go` — 测试 DDL 同步新增列

### 接口变更

新增端点（向后兼容，原 `/observability/overview` 不变）：
- `GET /api/v1/observability/summary` — 轻量概览
- `GET /api/v1/observability/agent` — Agent 详细数据

### 配置变更
无

### 回滚方案
所有新字段均有 DEFAULT 0 默认���，GORM AutoMigrate 自动处理。如需回滚，删除前端 agent/page.tsx 和 i18n 新增 key 即可。

## 闭环验收

| 验收项 | 结果 |
|-------|------|
| go build ./... | ✅ 通过 |
| go test ./pkg/agent/... | ✅ 通过 |
| npm run build | ✅ 通过，/tasks/agent 页面成功构建 |
| CompletionResult Token 传递 | ✅ agentLLMAdapter 已修复 |
| Prometheus 指标定义 | ✅ 9 个 codescalpel_agent_* 指标 |
| Engine 埋点 | ✅ 4 个执行方法 + 2 个 tool step 方法 + planner + synthesizer |
| DB 聚合 | ✅ SetSuccess/SetFailed 自动汇总 |
| API 新端点 | ✅ /summary + /agent |
| 前端 Agent Tab | ✅ 指标卡片 + 工具表 + Token + 工作流 + 会话列表 |

## 遗留问题
无

## 上线建议
可直接发布，所有变更向后兼容。
