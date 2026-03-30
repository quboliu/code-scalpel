# 需求分析：Agent 框架演进 Phase 2 — 上下文工程

## 需求背景

Phase 1 完成了基础加固。Phase 2 是影响 Agent 质量的最关键改进：从字符级截断升级到语义级上下文管理。

参考 Anthropic 文章：
- *Effective Context Engineering*：Compaction + Just-In-Time 动态加载
- *Advanced Tool Use*：Progressive Tool Discovery，token 减少 85%

## 目标

1. **ContextManager 组件**：统一管理 Planner/Synthesizer 的上下文构建，用语义摘要替代硬编码字符截断
2. **Token Budget 管控**：为 Session 设置 token 上限，接近上限时触发 Compaction 或优雅降级
3. **Progressive Tool Discovery**：当工具数 > 15 时，仅加载高频工具描述，其余按需通过 `search_tools` 元工具发现

## 非目标

- 不涉及并行工具调用（Phase 3）
- 不涉及多 Agent 编排（Phase 3）
- 不改变工具执行逻辑

## 影响范围

| 文件 | 变更类型 |
|------|----------|
| `pkg/agent/context_manager.go` | 新建 |
| `pkg/agent/planner.go` | 重构：委托 ContextManager 构建上下文 |
| `pkg/agent/synthesizer.go` | 重构：委托 ContextManager 构建上下文 |
| `pkg/agent/engine.go` | 集成 Token Budget 检查 |
| `pkg/agent/types.go` | 增加 ContextManager 相关类型 |
| `internal/config/config.go` | AgentConfig 增加 TokenBudget 配置 |
| `pkg/agent/composite_executor.go` | 新增 search_tools 元工具注册 |

## 验收标准

1. Planner 上下文构建统一由 ContextManager 管理，不再有硬编码截断常量
2. 步骤历史 Compaction：最近 3 步完整，之前步骤做语义摘要
3. Token Budget：超过阈值时优雅降级（触发 Compaction 或直接 Synthesize）
4. search_tools 元工具可用，工具数 > 15 时仅加载 5 个高频工具 + search_tools
5. 所有现有测试通过
