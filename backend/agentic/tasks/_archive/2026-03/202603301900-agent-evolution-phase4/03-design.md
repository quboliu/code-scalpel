# 方案设计：Agent 框架演进 Phase 4

## Session Relay 机制

### 数据模型
AgentSession 新增：
- `parent_session_id`：父 Session ID
- `relay_chain_id`：接力链标识（首个 Session 的 ID）
- `relay_sequence`：链中顺序号（0 = 首个）
- `progress_summary`：交接摘要

新增 `AgentStatusRelayed` 状态。

### SessionRelay 组件
- `Handoff()`：加载当前 Session 步骤 → LLM 生成交接摘要 → 创建接力 Session → 标记当前为 relayed
- 交接摘要包含：已完成分析、未完成任务、下一步建议
- LLM 不可用时自动 fallback 到规则摘要

### Planner 上下文注入
- `BuildRelayContext()` 生成接力上下文字符串
- `PlanNextOptions.RelayContext` 注入到 Planner 的 user prompt 开头
- 接力 Session 只在首轮注入，避免重复

## 回滚方案
新增字段和组件不影响现有逻辑。`git revert` 即可。
