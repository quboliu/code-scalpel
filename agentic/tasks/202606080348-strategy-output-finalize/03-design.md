# 03 方案设计

## 候选方案

### 方案 A：只抽普通 report synthesis

把 `synthesizer.Synthesize` 和 `SetSuccess` 抽出，artifact 与 profile card 仍留在 `executeCardStrategy`。

优点：改动小。

缺点：output format 分流仍散在主执行函数里，profile card 特殊逻辑继续撑长主线。

### 方案 B：抽完整输出收尾 Module

新增 `finalizeCardStrategyOutput(ctx, params)`，内部处理 artifact/report/profile card，并返回 final status。

优点：执行循环和输出收尾分离清楚；新增 output format 有明确位置；profile card 特殊逻辑局部化。

缺点：需要传入参数较多，但这些参数正是输出收尾的真实依赖。

## 最终方案

采用方案 B。

新增内部结构：

```go
type cardStrategyOutputParams struct {
    SessionID uuid.UUID
    ProjectID string
    Strategy *Strategy
    Skill *models.Skill
    Vars map[string]string
    History []stepRecord
    StepNum int
}
```

新增方法：

```go
func (e *Engine) finalizeCardStrategyOutput(ctx context.Context, p cardStrategyOutputParams) string
```

返回值：

- `"success"`：输出收尾成功。
- `"failed"`：输出收尾失败或超时。

`executeCardStrategy` step 循环结束后调用：

```go
finalStatus = e.finalizeCardStrategyOutput(ctx, params)
```

## 实施切片

1. 新增 `pkg/agent/strategy_output.go`。
2. 迁移 artifact/report/profile-card 收尾逻辑。
3. `executeCardStrategy` 调用新方法并设置 `finalStatus`。
4. 补测试：
   - artifact 输出直接成功，不调用 synthesis。
   - report 输出调用 synthesis，写入 session result。

## 兼容性

- `SetSuccess` / `SetFailed` 调用保持原样。
- SSE event 类型与 payload 保持原样。
- profile card phase / retry / persist 逻辑保持原样。

## 回滚方案

无数据库迁移。若发现异常，回滚本 commit 即可恢复原内联实现。

## 验证方案

- `go test ./pkg/agent ./pkg/api/doccreation`
- `git diff --check`
- `docker compose -f deployments/docker-compose.yml up -d --build server`
- `curl -fsS http://localhost:8080/health`
