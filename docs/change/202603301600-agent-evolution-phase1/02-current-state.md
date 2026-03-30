# 现状分析：Agent 框架演进 Phase 1

## 当前实现位置

### 1. plannedAction（types.go:124-129）
```go
type plannedAction struct {
    Done      bool            `json:"done"`
    ToolName  string          `json:"tool_name,omitempty"`
    ToolArgs  json.RawMessage `json:"tool_args,omitempty"`
    Reasoning string          `json:"reasoning"`
}
```
无 Think 字段，Planner 只能选择"调用工具"或"结束"。

### 2. executeFreeForm ReAct 循环（engine.go:466-526）
每轮只有两个分支：
- `action.Done == true` → Synthesize
- 否则 → 执行工具

缺少"暂停思考"分支。

### 3. isTransientError（engine.go:906-914）
```go
func isTransientError(err error) bool {
    msg := err.Error()
    return strings.Contains(msg, "timeout") || ...
}
```
基于错误消息字符串匹配，脆弱且不可扩展。

### 4. Broadcaster emit（broadcaster.go:80-93）
```go
select {
case ch <- event:
default:
    // Drop event if subscriber is too slow
}
```
静默丢弃，无日志、无指标、无降级策略。

### 5. executeToolStep 重复（engine.go:528-601 和 817-883）
`executeToolStep` 和 `executeToolStepWithExecutor` 逻辑完全相同，仅 executor 来源不同。

## 已知问题

- Planner 无法在工具调用间进行深度反思，导致复杂场景中出现无效工具调用
- 不同 LLM provider 或 Neo4j 驱动的错误消息格式可能不包含预期关键字
- SSE 慢消费者会丢失步骤事件，前端显示步骤数与实际不一致
- 两处 executeToolStep 逻辑重复，修改一处时容易遗漏另一处
