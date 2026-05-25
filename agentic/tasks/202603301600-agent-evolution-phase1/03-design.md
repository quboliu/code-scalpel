# 方案设计：Agent 框架演进 Phase 1

## 1. Think Tool

### 方案
扩展 `plannedAction` 增加 `Think` 字段。Engine ReAct 循环增加第三分支。

### 变更点
- `types.go`：plannedAction 增加 `Think string`
- `planner.go`：system prompt 增加 think 用法说明
- `engine.go`：executeFreeForm / executeFreeFormWithExecutor 中增加 think 分支
- think 步骤记录为 `StepType="think"`，不消耗工具执行步数

## 2. 结构化错误类型

### 方案
新建 `errors.go`，定义 `TransientError` 接口。替换 `isTransientError()` 中的字符串匹配。

### 变更点
- 新建 `pkg/agent/errors.go`
- `engine.go`：`isTransientError()` 改为类型断言
- 保留字符串匹配作为 fallback（兼容未包装的第三方错误）

## 3. 统一 executeToolStep

### 方案
合并 `executeToolStep` 和 `executeToolStepWithExecutor` 为单一方法，接受 executor 参数。

### 变更点
- `engine.go`：删除 `executeToolStep`，所有调用方改用 `executeToolStepWithExecutor`（重命名为 `executeToolStep`）
- 使用 `e.executor` 作为默认 executor 参数

## 4. Broadcaster 背压

### 方案
事件丢弃时：丢弃 channel 中最旧事件腾出空间，记录日志，递增 Prometheus 计数器。

### 变更点
- `broadcaster.go`：替换 default 分支逻辑
- `pkg/metrics/metrics.go`：增加 `AgentEventDropsTotal` 计数器

## 回滚方案

所有改动都是向后兼容的代码级变更。如需回滚，`git revert` 即可。

## 验证方案

1. `go build ./...` 编译通过
2. `go vet ./...` 无警告
3. `go test ./pkg/agent/...` 所有测试通过
4. 手动验证：Planner 可正确返回 think 动作
