# 03 方案设计

## 候选方案

### 方案 A：抽一个函数返回三元组

新增：

```go
func (e *Engine) runCardStrategySteps(ctx context.Context, p cardStrategyStepParams) ([]stepRecord, int, bool)
```

优点：改动直接。

缺点：返回值语义靠位置记忆，不利于后续扩展。

### 方案 B：使用 params / result 结构

新增：

```go
type cardStrategyStepParams struct { ... }
type cardStrategyStepResult struct {
    History []stepRecord
    StepNum int
    Completed bool
}
```

优点：接口含义清楚，后续可加 skip / retry / failure reason。

缺点：多两个小结构。

## 最终方案

采用方案 B。

新增 `pkg/agent/strategy_steps.go`，实现：

```go
func (e *Engine) runCardStrategySteps(ctx context.Context, p cardStrategyStepParams) cardStrategyStepResult
```

`Completed=false` 表示 step loop 已经处理了 session failure / event，调用方应直接 return。

## 实施切片

1. 新增 `strategy_steps.go`。
2. 把 `executeCardStrategy` 的 step loop 迁入 `runCardStrategySteps`。
3. `executeCardStrategy` 改为：

```go
stepResult := e.runCardStrategySteps(...)
if !stepResult.Completed { return }
finalStatus = e.finalizeCardStrategyOutput(...)
```

4. 补测试：
   - 成功 step 输出写回 `vars["step.<tool>"]`。
   - cancel 或 timeout 早停返回 `Completed=false`。

## 兼容性

- session 状态和 SSE event 保持原样。
- step number 递增规则保持原样。
- profile card tools phase 标记保持原样。

## 回滚方案

无数据库迁移。若异常，回滚本 commit 即可恢复内联 step loop。

## 验证方案

- `go test ./pkg/agent ./pkg/api/doccreation`
- `git diff --check`
- `docker compose -f deployments/docker-compose.yml up -d --build server`
- `curl -fsS http://localhost:8080/health`
