# 现状分析：Agent 框架演进 Phase 2

## 当前上下文管理

### Planner 历史截断（planner.go:114-118）
```go
if len(output) > 4000 {
    output = output[:3000] + "\n...(中间部分已截断)...\n" + output[len(output)-800:]
}
```
- 字符级截断，不考虑语义
- 硬编码 4000/3000/800 常量
- LLM 不知道丢失了什么关键信息

### Synthesizer 历史截断（synthesizer.go:47-49）
```go
if len(output) > 8000 {
    output = output[:6000] + "\n...(中间部分已截断)...\n" + output[len(output)-1500:]
}
```
- 同样的字符级截断，阈值不同

### Token 计数
- 在 planner.go 和 synthesizer.go 中记录 LLM 调用的 token 用量
- 通过 Prometheus 指标暴露
- **但不用于任何控制逻辑**

### 工具描述注入
- `formatToolInfos()` 将所有工具描述注入 Planner system prompt
- 当前 23 个 Neo4j 工具 + 4 个 Generation 工具 = 27 个工具
- 工具描述约 3000 tokens，固定消耗在每次 Planner 调用中

## 关键数据流

```
Planner 每轮调用：
  systemPrompt = plannerSystemPrompt(所有工具描述) ← ~3000 tokens 固定开销
  userPrompt = 目标 + 项目ID + 所有历史步骤(截断后) ← 随步骤增加线性增长
```

## 已知问题

1. 步骤 10 之后，历史上下文可能超过 50k tokens，截断丢失大量信息
2. 工具描述始终全量加载，浪费约 3000 tokens / 每轮
3. 无 token 预算控制，可能导致 LLM 调用持续累积 token 成本
