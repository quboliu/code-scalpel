# 需求分析：Agent 框架演进 Phase 1 — 加固基础

## 需求背景

基于 Anthropic Engineering Blog 21 篇文章的最佳实践对标分析，当前 Agent 框架存在以下基础层面的反模式，需要在不改变整体架构的前提下修复。

## 目标

1. **引入 Think Tool**：让 Planner 在工具调用间暂停思考，提升复杂分析决策质量
2. **结构化错误类型**：替换字符串匹配的瞬时错误检测，建立类型安全的错误体系
3. **工具参数 Schema 校验**：替换静默使用默认值的行为，校验失败返回可操作提示
4. **Broadcaster 背压机制**：替换静默丢弃事件的行为，增加有损降级 + 日志记录

## 非目标

- 不涉及上下文管理重构（Phase 2）
- 不涉及并行化或多 Agent（Phase 3）
- 不改变现有 API 接口契约
- 不改变数据库 schema（仅增加新的 step_type 值 "think"）

## 影响范围

| 文件 | 变更类型 |
|------|----------|
| `pkg/agent/types.go` | 扩展 plannedAction 结构 |
| `pkg/agent/engine.go` | 增加 think 分支、统一 executeToolStep |
| `pkg/agent/planner.go` | system prompt 增加 think 能力说明 |
| `pkg/agent/broadcaster.go` | 替换静默丢弃为有损降级 |
| `pkg/agent/errors.go` | 新建：结构化错误类型 |
| `pkg/agent/engine_recovery_test.go` | 增加 think tool 和错误类型测试 |

## 验收标准

1. Planner 可以返回 think 动作，Engine 正确记录为 step_type="think" 且不调用工具
2. `isTransientError()` 基于接口类型判断而非字符串匹配
3. Broadcaster 丢弃事件时记录日志和 Prometheus 计数器
4. 所有现有测试通过
5. `go build ./...` 和 `go vet ./...` 无错误
