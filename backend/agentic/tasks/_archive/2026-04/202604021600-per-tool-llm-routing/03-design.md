# 方案设计：Per-Tool LLM 路由（阶段 2）

## 文档信息

- Task ID: 202604021600-per-tool-llm-routing
- 任务级别: A 级
- 日期: 2026-04-02

## 设计概要

在 ProviderRegistry 中新增 tool→provider 路由表。通过 context key 将解析后的 provider 传递给工具。需要 LLM 的工具实现可选接口 `LLMAwareTool`，在执行前由 `dispatchTool` 注入 provider。

## 核心设计

### 1. ProviderRegistry 扩展

**变更**：`pkg/agent/provider_registry.go`

新增路由表字段和方法：

```go
type ProviderRegistry struct {
    // ... 现有字段 ...
    toolRoutes map[string]string  // tool name → provider name
}

// ForTool 返回工具级路由的 provider，fallback 到默认
func (r *ProviderRegistry) ForTool(toolName string) (*ProviderEntry, error)

// SetToolRoute 设置工具级路由
func (r *ProviderRegistry) SetToolRoute(toolName, providerName string) error

// RemoveToolRoute 移除工具级路由
func (r *ProviderRegistry) RemoveToolRoute(toolName string)

// ToolRoutes 返回所有路由的快照
func (r *ProviderRegistry) ToolRoutes() map[string]string

// ToolRouteDetails 返回 JSON 友好的路由详情
func (r *ProviderRegistry) ToolRouteDetails() map[string]BindingDetail
```

路由优先级：tool route > component binding > default provider。

### 2. LLMAwareTool 可选接口

**变更**：`pkg/agent/tool.go`

```go
// LLMAwareTool is an optional interface for tools that need LLM access.
// Tools implementing this interface will receive a provider from the
// Per-Tool LLM routing system before execution.
type LLMAwareTool interface {
    Tool
    // SetLLMProvider injects the LLM provider for this execution.
    // Called by dispatchTool before Execute, based on the tool routing table.
    SetLLMProvider(provider CompletionProvider, model string)
}
```

**设计选择**：用 `SetLLMProvider` 而非 context.Value，原因：
- 类型安全 — 编译时检查，不需要类型断言
- 显式 — 工具声明自己需要 LLM
- 工具可以在 Execute 内部直接使用，无需从 ctx 解包

### 3. GenerateWithTemplateTool 改造

**变更**：`pkg/agent/tools/generation.go`

```go
type GenerateWithTemplateTool struct {
    Deps       *GenerationDeps
    overrideLLM generation.CompletionProvider  // Per-tool routing override
    overrideModel string
}

func (t *GenerateWithTemplateTool) SetLLMProvider(provider agent.CompletionProvider, model string) {
    // 适配 agent.CompletionProvider → generation.CompletionProvider
    if adapted, ok := provider.(generation.CompletionProvider); ok {
        t.overrideLLM = adapted
        t.overrideModel = model
    }
}

func (t *GenerateWithTemplateTool) Execute(ctx context.Context, args map[string]any) (any, error) {
    llm := t.Deps.LLM
    if t.overrideLLM != nil {
        llm = t.overrideLLM
    }
    // 使用 llm 执行...
}
```

### 4. dispatchTool 注入逻辑

**变更**：`pkg/agent/loop.go` 的 `dispatchTool` 方法

在执行工具前，检查 tool routing 并注入 provider：

```go
func (l *AgentLoop) dispatchTool(ctx context.Context, toolName, argsJSON string) (string, error) {
    // ... 现有的 hook/safety 检查 ...

    // Per-tool LLM routing: inject provider if tool is LLM-aware
    if l.providerRegistry != nil {
        if tool, ok := l.registry.Get(toolName); ok {
            if llmTool, ok := tool.(LLMAwareTool); ok {
                if entry, err := l.providerRegistry.ForTool(toolName); err == nil {
                    llmTool.SetLLMProvider(entry.Provider, entry.Model)
                }
            }
        }
    }

    // ... 继续现有的 dispatch 逻辑 ...
}
```

**注意**：AgentLoop 需要新增 `providerRegistry` 字段引用，由 Engine 构造时传入。

### 5. API 端点

**变更**：`pkg/api/agent/handler.go`

```
GET  /agent/tool-routes   — 获取工具级路由表
PUT  /agent/tool-routes   — 修改路由
```

#### GET /agent/tool-routes 响应

```json
{
  "routes": {
    "generate_with_template": { "provider": "deepseek", "model": "deepseek-chat" }
  },
  "routable_tools": ["generate_with_template"]
}
```

`routable_tools` 列出所有实现了 `LLMAwareTool` 的工具名，帮助前端知道哪些工具可以配置路由。

### 6. 前端改造

在 LLM 配置页面新增 "Tool Routes" 卡片：
- 列出所有可路由的工具
- 每个工具显示当前 provider，下拉框可切换
- 未配置路由的工具显示 "(default)"

## 变更点清单

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `pkg/agent/provider_registry.go` | 扩展 | 新增 toolRoutes + ForTool/SetToolRoute/ToolRoutes |
| `pkg/agent/provider_registry_test.go` | 扩展 | 新增路由相关测试 |
| `pkg/agent/tool.go` | 扩展 | 新增 LLMAwareTool 接口 |
| `pkg/agent/loop.go` | 小改 | dispatchTool 注入 + AgentLoop 新增 providerRegistry 字段 |
| `pkg/agent/engine.go` | 小改 | 传递 registry 给 AgentLoop |
| `pkg/agent/tools/generation.go` | 小改 | GenerateWithTemplateTool 实现 LLMAwareTool |
| `pkg/api/agent/handler.go` | 扩展 | 新增 2 个 API 端点 |
| 前端 LLM 页面 | 扩展 | Tool Routes 卡片 |
| `web/app/src/lib/api.ts` | 扩展 | 新增类型和 API 方法 |

## 兼容性影响

- **Tool 接口不变**：`LLMAwareTool` 是可选接口，不影响现有工具
- **API 兼容**：新增端点，不影响现有端点
- **行为兼容**：未配置路由的工具使用默认 provider，行为不变

## 回滚方案

移除 `LLMAwareTool` 接口、ProviderRegistry 的 toolRoutes 字段、dispatchTool 的注入逻辑。所有工具回退到构造时注入的 provider。
