# 现状分析：Per-Tool LLM 路由（阶段 2）

## 文档信息

- Task ID: 202604021600-per-tool-llm-routing
- 日期: 2026-04-02

## 工具与 LLM 的关系

### 工具分类（共 26 个）

| 类别 | 数量 | 是否需要 LLM | 示例 |
|------|------|-------------|------|
| Graph 查询 | 21 | 否 | search_entities, get_callers, detect_dead_code |
| File 查询 | 1 | 否 | get_source_code |
| Generation | 4 | 仅 1 个 | generate_with_template（直接调用 LLM） |

### LLM 调用路径

唯一直接调用 LLM 的工具是 `GenerateWithTemplateTool`：

```go
// pkg/agent/tools/generation.go:201
completion, completeErr := t.Deps.LLM.Complete(ctx, generation.CompletionRequest{...})
```

其 LLM 通过 `GenerationDeps.LLM` 在构造时硬注入（`router.go:545`），运行时无法切换。

### 工具执行流程

```
LLM 决策 → tool_use 块 → dispatchTool() → Tool.Execute() → 返回结果
                                ↓
                      中间件链（Log/Metrics/Safety/...）
                                ↓
                      Tool 自己决定是否调用 LLM
```

关键：`dispatchTool` 和中间件链**不感知 LLM**，工具的 LLM 依赖在构造时已固定。

### ProviderRegistry 当前能力

阶段 1 已有：
- `ForComponent(component)` — 按组件获取 provider
- `SetBinding(component, providerName)` — 设置组件绑定

缺少：
- 按工具名获取 provider 的方法
- 工具级路由表
