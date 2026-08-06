# 03 方案设计

## 候选方案

### 方案 A：只把代码块搬成函数

新增 `buildSkillRuntimeVars(...) map[string]string`，让 `executeCardStrategy` 直接调用。

优点：改动最小，行为最容易保持一致。

缺点：Skill runtime 相关 helper 仍可能散在 `engine.go`。

### 方案 B：建立 `skill_runtime.go`

新增 `pkg/agent/skill_runtime.go`，把 strategy runtime vars 构建放进去；同时保持已有 `skillRunInput` / freeform options helper 的位置不做大搬迁。

优点：让新 Module 有明确文件承载，同时避免扩大本次重构范围。

缺点：Skill runtime 相关 helper 暂时仍分布在两个文件；后续可再收敛。

### 方案 C：一次性把所有 Skill runtime helper 移到新文件

把 `skillRunInput`、`prepareFreeformSkillOptions`、strategy runtime vars 都移入 `skill_runtime.go`。

优点：Module 最集中。

缺点：本次 diff 变大，容易混入纯搬迁，降低审查信噪比。

## 最终方案

采用方案 B。

新增 `buildSkillRuntimeVars(projectID string, sessionID uuid.UUID, deck *models.Skill, inputJSON string, options map[string]string) map[string]string`。

`executeCardStrategy` 改为：

```go
vars := buildSkillRuntimeVars(projectID, sessionID, deck, inputJSON, options)
```

其余 step 执行逻辑不变。

## 实施切片

1. 新增 `pkg/agent/skill_runtime.go`。
2. 把当前 runtime vars 构建规则原样迁入 `buildSkillRuntimeVars`。
3. `executeCardStrategy` 调用新函数。
4. 新增单测覆盖：
   - 基础变量。
   - `inputJSON` 字段读取。
   - `options` 覆盖 Skill 默认 diagram set。
   - 缺失 `reference_document_ids` 时注入空字符串。
   - 缺失 `output_language` 时默认 `zh`。

## 兼容性

无外部接口变更。

无数据库结构变更。

变量优先级保持不变。

## 回滚方案

本任务无迁移。若出现问题，回滚本 commit 即可恢复内联变量构建逻辑。

## 验证方案

- `go test ./pkg/agent ./pkg/api/doccreation`
- `git diff --check`
- `docker compose -f deployments/docker-compose.yml up -d --build server`
- `curl -fsS http://localhost:8080/health`
