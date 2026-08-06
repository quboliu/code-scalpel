# 03 方案设计

## 候选方案

### 方案 A：只提取两个小 helper

分别提取 `parseSkillSourceJobID`、`parseSkillOutputLanguage`，`goal` 仍在 freeform 分支解析。

优点：改动更小。

缺点：仍然把同一个输入契约拆成多个浅 helper，调用方仍要知道字段组合。

### 方案 B：提取 `SkillRunInput`

新增内部结构：

```go
type skillRunInput struct {
    Goal           string
    SourceJobID    *uuid.UUID
    OutputLanguage string
}
```

通过 `parseSkillRunInput(inputJSON string) skillRunInput` 一次性解析。`RunSkill` / `RunSkillGlobal` 共享解析结果。

优点：接口代表完整概念，后续新增字段只改一处；测试面清楚。

缺点：多一个小 Module，但它承载真实输入契约，不是单纯搬代码。

## 最终方案

采用方案 B。

## 实施切片

1. 在 `pkg/agent/engine.go` 新增 `skillRunInput` 与 `parseSkillRunInput`。
2. `RunSkill` / `RunSkillGlobal` 启动时各调用一次 `parseSkillRunInput`。
3. `CreateCardSession` 使用 `runInput.SourceJobID` / `runInput.OutputLanguage`。
4. freeform 分支使用 `runInput.Goal`。
5. 新增单测覆盖解析行为。

## 兼容性

- 非法 JSON：保持现状，返回零值。
- 非法 `source_job_id`：保持现状，返回 nil。
- 缺失字段：保持现状，返回零值。
- 字段类型非字符串：保持现状，忽略。

## 回滚方案

本任务无数据库迁移。若出现问题，回滚本 commit 即可恢复旧入口内联解析。

## 验证方案

- `go test ./pkg/agent ./pkg/api/doccreation`
- `git diff --check`
- 重建并重启 `server` 容器。
- `curl -fsS http://localhost:8080/health`
