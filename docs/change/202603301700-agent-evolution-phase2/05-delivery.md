# 交付总结：Agent 框架演进 Phase 2 — 上下文工程

## 变更说明

### 改了什么

1. **ContextManager 组件**（新建 `context_manager.go`）
   - `CompactHistory()`：分层压缩步骤历史（最近 3 步完整，之前 ≤200 字符摘要）
   - `CompactHistoryForSynthesis()`：Synthesizer 专用压缩（最近 5 步完整，之前 ≤500 字符）
   - `CheckBudget()`：Token Budget 三级检查（OK / Warning / Critical）
   - `FormatBudgetHint()`：为 Planner 生成预算提示文本
   - `SelectToolsForPlanner()`：Progressive Tool Discovery（工具 > 15 时精选高频工具）
   - `SearchTools()`：search_tools 元工具后端（关键词匹配工具描述）

2. **Planner 重构**（`planner.go`）
   - `PlanNext()` 增加 variadic `PlanNextOptions` 参数（向后兼容）
   - 当 ContextManager 可用时：
     - 步骤历史通过 CompactHistory 压缩后再注入 prompt
     - 工具描述通过 SelectToolsForPlanner 精选后注入
     - Budget 提示追加到 user prompt 末尾
   - 移除了硬编码的 4000/3000/800 字符截断常量

3. **Synthesizer 重构**（`synthesizer.go`）
   - `Synthesize()` 增加 variadic `SynthesizeOptions` 参数（向后兼容）
   - 当 ContextManager 可用时，步骤历史通过 CompactHistoryForSynthesis 压缩
   - 移除了硬编码的 8000/6000/1500 字符截断常量

4. **Engine 集成**（`engine.go`）
   - Engine 结构体新增 `contextMgr` 字段
   - `executeFreeForm` 和 `executeFreeFormWithExecutor` 中：
     - 每轮循环前检查 Token Budget
     - BudgetCritical 时跳过 Planner 直接 Synthesize
     - 拦截 `search_tools` 元工具调用，由 ContextManager 本地处理
     - Synthesize 调用传入 ContextManager

5. **配置扩展**（`config.go`）
   - `AgentConfig` 新增 `TokenBudget int`（环境变量 `AGENT_TOKEN_BUDGET`，默认 0 无限制）

### 改了哪些文件

| 文件 | 类型 |
|------|------|
| `pkg/agent/context_manager.go` | 新建 |
| `pkg/agent/planner.go` | 修改（PlanNextOptions + 移除硬编码截断） |
| `pkg/agent/synthesizer.go` | 修改（SynthesizeOptions + 移除硬编码截断） |
| `pkg/agent/engine.go` | 修改（ContextManager 集成 + Budget + search_tools） |
| `internal/config/config.go` | 修改（TokenBudget 字段） |

### 设计决策

- **Compaction 使用规则摘要而非 LLM 摘要**：避免 Compaction 本身消耗额外 token。后续 Phase 可升级为 LLM 语义摘要。
- **variadic options 模式**：保持 API 向后兼容，不需要修改所有调用方。
- **search_tools 在 Engine 层拦截**：不经过实际 Executor，避免 Neo4j 工具注册表感知元工具。
- **高频工具列表硬编码**：基于实际使用频率分析，5 个工具覆盖 80%+ 的首轮调用场景。

## 闭环验收

| 验收项 | 状态 |
|--------|------|
| Planner 上下文由 ContextManager 管理 | ✅ |
| 移除硬编码截断常量 | ✅ |
| Token Budget 三级响应 | ✅ |
| search_tools 元工具可用 | ✅ |
| 工具数 > 15 时 Progressive Discovery | ✅ |
| 所有现有测试通过 | ✅ 13/13 |
| go build / go vet 无错误 | ✅ |

## 后续待办

- Phase 3：并行工具调用 + Orchestrator-Worker + Evaluator-Optimizer
- 可选升级：将规则摘要升级为 LLM 语义摘要（需评估 token 成本/收益比）
