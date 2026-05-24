# 方案设计：市面主流 LLM Provider 全接入

## 文档信息

- Task ID: 202604031100-multi-provider-integration
- 任务级别: A 级
- 日期: 2026-04-03

## 核心设计

### 1. OpenAICompatibleClient — 泛化 DeepSeek

**新文件**：`pkg/generation/openai_compatible.go`

将 `deepseek.go` 中的核心逻辑提取为参数化的通用客户端。DeepSeek 客户端改为调用通用客户端的薄包装。

```go
type OpenAICompatibleClient struct {
    name        string    // provider 标识
    baseURL     string    // API base URL
    apiKey      string
    model       string    // 默认模型
    maxTokens   int
    temperature float64
    httpClient  *http.Client
    contextWindowSize int // 供 ProviderRegistry 使用
    apiPath     string    // 默认 "/v1/chat/completions"，可覆盖
}

type OpenAIClientConfig struct {
    Name              string
    BaseURL           string
    APIKey            string
    Model             string
    MaxTokens         int
    Temperature       float64
    Timeout           time.Duration
    ContextWindowSize int
    APIPath           string // 可选，默认 "/v1/chat/completions"
}
```

实现接口：`CompletionProvider` + `FunctionCallingProvider` + `StreamingFunctionCallingProvider`

**预配置工厂函数**：

```go
func NewOpenAIClient(cfg OpenAIClientConfig) *OpenAICompatibleClient    // apiPath = /v1
func NewQwenClient(cfg OpenAIClientConfig) *OpenAICompatibleClient     // apiPath = /compatible-mode/v1
func NewMiniMaxClient(cfg OpenAIClientConfig) *OpenAICompatibleClient  // apiPath = /v1
func NewGLMClient(cfg OpenAIClientConfig) *OpenAICompatibleClient      // apiPath = /api/paas/v4
func NewCustomClient(cfg OpenAIClientConfig) *OpenAICompatibleClient   // 完全自定义
```

DeepSeek 保留 `NewDeepSeekClient` 作为兼容入口，内部委托给 `OpenAICompatibleClient`。

### 2. AnthropicClient — Claude Provider

**新文件**：`pkg/generation/anthropic.go`

Anthropic Messages API 格式与 OpenAI 不同：

| 差异 | OpenAI | Anthropic |
|------|--------|-----------|
| 端点 | `/v1/chat/completions` | `/v1/messages` |
| 认证 | `Authorization: Bearer` | `x-api-key` + `anthropic-version` |
| Content | `string` | `[]ContentBlock` |
| Tool calls | `tool_calls[]` in message | `tool_use` content block |
| Tool result | `role: "tool"` message | `tool_result` content block |
| Streaming | `data: {"choices":[...]}` | `data: {"type":"content_block_delta",...}` |

```go
type AnthropicClient struct {
    baseURL     string   // https://api.anthropic.com
    apiKey      string
    model       string   // claude-sonnet-4-20250514
    maxTokens   int
    temperature float64
    httpClient  *http.Client
    contextWindowSize int
}
```

实现接口：`CompletionProvider` + `FunctionCallingProvider` + `StreamingFunctionCallingProvider`

内部需要：
- `agent.Message` → Anthropic content blocks 转换
- Anthropic response → `generation.ChatCompletionResult` 转换
- SSE 流式解析（event types: `message_start`, `content_block_start`, `content_block_delta`, `message_delta`, `message_stop`）

### 3. 配置体系

**变更**：`internal/config/config.go`

```go
// LLMProviderConfig describes a single LLM provider's connection settings.
type LLMProviderConfig struct {
    Enabled           bool          `json:"enabled"`
    Name              string        `json:"name"`               // 唯一标识
    Type              string        `json:"type"`               // "openai-compatible" | "anthropic"
    BaseURL           string        `json:"base_url"`
    APIKey            string        `json:"api_key"`
    Model             string        `json:"model"`              // 默认模型
    MaxTokens         int           `json:"max_tokens"`
    Temperature       float64       `json:"temperature"`
    Timeout           time.Duration `json:"timeout"`
    ContextWindowSize int           `json:"context_window_size"`
    APIPath           string        `json:"api_path,omitempty"` // 覆盖默认 API 路径
}
```

环境变量体系（每个 provider 一组）：

```
# OpenAI
PROVIDER_OPENAI_ENABLED=true
PROVIDER_OPENAI_API_KEY=sk-...
PROVIDER_OPENAI_MODEL=gpt-4o
PROVIDER_OPENAI_BASE_URL=https://api.openai.com
PROVIDER_OPENAI_CONTEXT_WINDOW=128000

# Claude
PROVIDER_CLAUDE_ENABLED=true
PROVIDER_CLAUDE_API_KEY=sk-ant-...
PROVIDER_CLAUDE_MODEL=claude-sonnet-4-20250514
PROVIDER_CLAUDE_CONTEXT_WINDOW=200000

# Qwen
PROVIDER_QWEN_ENABLED=true
PROVIDER_QWEN_API_KEY=sk-...
PROVIDER_QWEN_MODEL=qwen-max
PROVIDER_QWEN_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode
PROVIDER_QWEN_CONTEXT_WINDOW=128000

# 自定义本地模型
PROVIDER_CUSTOM_ENABLED=true
PROVIDER_CUSTOM_BASE_URL=http://localhost:8000
PROVIDER_CUSTOM_MODEL=my-local-model
PROVIDER_CUSTOM_CONTEXT_WINDOW=32000
```

**向后兼容**：保留现有 `DEEPSEEK_*` 环境变量，作为 `PROVIDER_DEEPSEEK_*` 的别名。

### 4. Provider 预置配置

在代码中预置各 provider 的默认值：

```go
var PresetProviders = map[string]LLMProviderConfig{
    "openai":   {Type: "openai-compatible", BaseURL: "https://api.openai.com",      Model: "gpt-4o",               ContextWindowSize: 128_000, MaxTokens: 4096, Temperature: 0.2},
    "deepseek": {Type: "openai-compatible", BaseURL: "https://api.deepseek.com",    Model: "deepseek-chat",        ContextWindowSize: 128_000, MaxTokens: 4000, Temperature: 0.2},
    "qwen":     {Type: "openai-compatible", BaseURL: "https://dashscope.aliyuncs.com/compatible-mode", Model: "qwen-max", ContextWindowSize: 128_000, MaxTokens: 4096, Temperature: 0.2},
    "minimax":  {Type: "openai-compatible", BaseURL: "https://api.minimax.chat",    Model: "MiniMax-Text-01",      ContextWindowSize: 128_000, MaxTokens: 4096, Temperature: 0.2},
    "glm":      {Type: "openai-compatible", BaseURL: "https://open.bigmodel.cn/api/paas", Model: "glm-4",          ContextWindowSize: 128_000, MaxTokens: 4096, Temperature: 0.2, APIPath: "/v4/chat/completions"},
    "claude":   {Type: "anthropic",         BaseURL: "https://api.anthropic.com",   Model: "claude-sonnet-4-20250514", ContextWindowSize: 200_000, MaxTokens: 4096, Temperature: 0.2},
}
```

### 5. Router 自动注册

**变更**：`pkg/api/router.go`

```go
// 遍历所有配置的 provider，有 API key 的自动注册
for name, provCfg := range resolvedProviders {
    if provCfg.APIKey == "" { continue }
    
    var llmProvider CompletionProvider
    switch provCfg.Type {
    case "openai-compatible":
        llmProvider = NewOpenAICompatibleClient(OpenAIClientConfig{
            Name: name, BaseURL: provCfg.BaseURL, ...
        })
    case "anthropic":
        llmProvider = NewAnthropicClient(AnthropicConfig{...})
    }
    
    if llmProvider != nil && llmProvider.Available() {
        providerRegistry.Register(agent.ProviderEntry{
            Name: name, Provider: agentLLMAdapter{llmProvider},
            Model: provCfg.Model, ContextWindowSize: provCfg.ContextWindowSize,
        })
    }
}
```

## 变更点清单

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `pkg/generation/openai_compatible.go` | **新建** | 通用 OpenAI 兼容客户端 |
| `pkg/generation/anthropic.go` | **新建** | Claude/Anthropic 客户端 |
| `pkg/generation/deepseek.go` | 重构 | 改为 OpenAICompatibleClient 的薄包装 |
| `internal/config/config.go` | 扩展 | LLMProviderConfig + 多 provider 配置 |
| `pkg/api/router.go` | 重构 | 遍历配置注册所有 provider |
| 前端 LLM 页面 | 保持 | 已有动态 provider 列表，无需改动 |
