# 需求分析：Agent 框架演进 Phase 4 — Session Relay

## 需求背景

当前 Agent 单 Session 最多 20 步 / 5 分钟。对于复杂分析任务，可能在达到上限前无法完成。Phase 4 引入 Session Relay（会话接力）机制，使分析任务可以跨越多个 Session 持续推进。

参考 Anthropic *Effective Harnesses*：progress.txt + Git + Feature List 三重持久化，新 Session 启动时自动加载上次进度。

## 目标

1. **数据模型扩展**：AgentSession 增加父子关系和接力链字段
2. **SessionRelay 组件**：生成交接摘要，创建接力 Session
3. **自动接力触发**：接近 MaxSteps 上限且任务未完成时自动 Handoff
4. **接力 Session 上下文注入**：新 Session 的 Planner 收到前序工作摘要

## 非目标

- 不涉及前端接力链展示（后续任务）
- 不涉及手动触发接力的 API

## 影响范围

| 文件 | 变更类型 |
|------|----------|
| `internal/models/agent_session.go` | 增加接力字段 |
| `pkg/agent/session_relay.go` | 新建 |
| `pkg/agent/session.go` | 增加接力相关 Store 方法 |
| `pkg/agent/engine.go` | 集成自动接力检查 |
| `pkg/agent/types.go` | SessionResult 增加接力信息 |

## 验收标准

1. AgentSession 支持 ParentSessionID / RelayChainID / RelaySequence / ProgressSummary
2. SessionRelay 可生成交接摘要并创建接力 Session
3. 接力 Session 的 Planner 收到前序摘要
4. 所有现有测试通过
