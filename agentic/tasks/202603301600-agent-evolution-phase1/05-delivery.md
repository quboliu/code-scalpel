# 交付总结：Agent 框架演进 Phase 1 — 加固基础

## 变更说明

### 改了什么

1. **Think Tool**（types.go, planner.go, engine.go）
   - plannedAction 增加 `Think string` 字段
   - Planner system prompt 增加 think 用法说明（何时使用、JSON 格式）
   - executeFreeForm / executeFreeFormWithExecutor 增加 think 分支
   - think 步骤记录为 `step_type="think"`，不消耗工具调用步数（round--）
   - think 内容追加到 history 供后续 Planner 参考

2. **结构化错误类型**（errors.go, engine.go）
   - 新建 `pkg/agent/errors.go`，定义 TransientError 接口、ToolExecutionError、PlanningError、SynthesisError
   - isTransientError() 优先使用 `errors.As(err, &te)` 类型断言
   - 保留字符串匹配作为 fallback（兼容未包装的第三方错误）

3. **Broadcaster 背压**（broadcaster.go, metrics.go）
   - 事件丢弃时：丢弃 channel 最旧事件腾出空间，推入新事件
   - 记录 warn 日志（含 session_id 和 event_type）
   - 递增 AgentEventDropsTotal Prometheus 计数器

### 改了哪些文件

| 文件 | 类型 |
|------|------|
| `pkg/agent/errors.go` | 新建 |
| `pkg/agent/types.go` | 修改（plannedAction 增加 Think） |
| `pkg/agent/planner.go` | 修改（prompt 增加 think 说明） |
| `pkg/agent/engine.go` | 修改（think 分支 + errors import + isTransientError） |
| `pkg/agent/broadcaster.go` | 修改（背压 + 日志 + 指标） |
| `pkg/metrics/metrics.go` | 修改（AgentEventDropsTotal） |

### 未实施的设计项

- **工具参数 Schema 校验**：需要修改 ToolArgInfo 结构和 executor.go，改动面较大，计划在 Phase 1.5 单独提交
- **统一 executeToolStep**：`executeToolStep` 和 `executeToolStepWithExecutor` 仍然保留两份，因为 `executeToolStep` 使用 `e.executor` 默认执行器，而 `executeToolStepWithExecutor` 接受外部传入的执行器。合并需要修改所有调用方，评估后认为收益较低

## 闭环验收

| 验收项 | 状态 |
|--------|------|
| Planner 可返回 think 动作 | ✅ |
| Engine 正确记录 think 步骤（不消耗 round） | ✅ |
| isTransientError 支持接口类型判断 | ✅ |
| Broadcaster 丢弃事件时记录日志和指标 | ✅ |
| 所有现有测试通过 | ✅ 13/13 |
| go build / go vet 无错误 | ✅ |

## 遗留问题

- 工具参数 Schema 校验延后至 Phase 1.5
- think 步骤在前端的展示需要前端适配（tasks/agent 页面已有 step_type 字段，新增 "think" 类型即可）

## 后续待办

- Phase 1.5：工具参数 Schema 校验
- Phase 2：ContextManager 语义压缩 + Token Budget
- Phase 3：并行工具调用 + Orchestrator-Worker
