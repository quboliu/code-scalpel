# 交付总结与闭环：市面主流 LLM Provider 全接入

## 文档信息

- Task ID: 202604031100-multi-provider-integration
- 日期: 2026-04-03

## 变更说明

### 改了什么

1. **OpenAICompatibleClient**：将 DeepSeek 客户端 661 行泛化为通用 OpenAI 兼容客户端，支持任意 `base_url + api_key + model`。预置工厂函数覆盖 OpenAI、Qwen、MiniMax、GLM。
2. **AnthropicClient**：新建 Claude/Anthropic Messages API 客户端，支持 content blocks、tool_use、streaming SSE。
3. **DeepSeek 薄包装**：原 `deepseek.go` 从 661 行重构为 ~70 行的薄包装，委托给 `OpenAICompatibleClient`。
4. **配置体系**：新增 `PROVIDER_*` 环境变量组（OpenAI/Claude/Qwen/MiniMax/GLM），以及 `CUSTOM_LLM_*` 环境变量支持自定义本地部署。
5. **Router 自动注册**：遍历所有配置的 provider，有凭证的自动注册到 ProviderRegistry。

### 支持的 Provider 清单

| Provider | 类型 | 默认 Base URL | 默认模型 | 环境变量前缀 |
|----------|------|---------------|----------|-------------|
| DeepSeek | OpenAI 兼容 | api.deepseek.com | deepseek-chat | `DEEPSEEK_*`（向后兼容） |
| OpenAI | OpenAI 兼容 | api.openai.com | gpt-4o | `PROVIDER_OPENAI_*` |
| Claude | Anthropic | api.anthropic.com | claude-sonnet-4-20250514 | `PROVIDER_CLAUDE_*` |
| Qwen | OpenAI 兼容 | dashscope.aliyuncs.com/compatible-mode | qwen-max | `PROVIDER_QWEN_*` |
| MiniMax | OpenAI 兼容 | api.minimax.chat | MiniMax-Text-01 | `PROVIDER_MINIMAX_*` |
| GLM | OpenAI 兼容 | open.bigmodel.cn/api/paas | glm-4 | `PROVIDER_GLM_*` |
| 自定义 | OpenAI 兼容 | 用户指定 | 用户指定 | `CUSTOM_LLM_*` |

### 改动了哪些文件

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `pkg/generation/openai_compatible.go` | **新建** | 通用 OpenAI 兼容客户端（~580 行） |
| `pkg/generation/anthropic.go` | **新建** | Claude/Anthropic 客户端（~420 行） |
| `pkg/generation/deepseek.go` | **重构** | 从 661 行改为 ~70 行薄包装 |
| `internal/config/config.go` | 扩展 | 17 个新环境变量 |
| `pkg/api/router.go` | 重构 | 遍历注册所有 provider |
| 前端 | **无改动** | 已有动态 provider 列表 |

### 配置变更

新增环境变量（全部可选，有 API key 的自动注册）：

```
PROVIDER_OPENAI_API_KEY / PROVIDER_OPENAI_MODEL / PROVIDER_OPENAI_BASE_URL
PROVIDER_CLAUDE_API_KEY / PROVIDER_CLAUDE_MODEL / PROVIDER_CLAUDE_BASE_URL
PROVIDER_QWEN_API_KEY / PROVIDER_QWEN_MODEL / PROVIDER_QWEN_BASE_URL
PROVIDER_MINIMAX_API_KEY / PROVIDER_MINIMAX_MODEL / PROVIDER_MINIMAX_BASE_URL
PROVIDER_GLM_API_KEY / PROVIDER_GLM_MODEL / PROVIDER_GLM_BASE_URL
CUSTOM_LLM_NAME / CUSTOM_LLM_API_KEY / CUSTOM_LLM_MODEL / CUSTOM_LLM_BASE_URL / CUSTOM_LLM_CONTEXT_WINDOW
```

### 回滚预案

删除 `openai_compatible.go` 和 `anthropic.go`，恢复 `deepseek.go` 原始版本，移除配置和 router 变更。

## 闭环验收

| 验收项 | 状态 | 证据 |
|--------|------|------|
| 通用 OpenAI 兼容 Client 支持任意 base URL | 通过 | OpenAICompatibleClient + 5 个工厂函数 |
| Claude Provider 实现 Messages API + tool_use | 通过 | AnthropicClient 完整实现 |
| 预配置 6 个 provider | 通过 | OpenAI/DeepSeek/Qwen/MiniMax/GLM/Claude |
| 自定义 provider 通过环境变量接入 | 通过 | CUSTOM_LLM_* 配置 |
| 编译通过 | 通过 | `go build ./...` 成功 |
| 现有测试不退化 | 通过 | agent 和 generation 包全部 PASS |
| 前端展示 | 通过 | 动态 provider 列表已有，无需改动 |
| 向后兼容 | 通过 | DeepSeek 薄包装 + DEEPSEEK_* 环境变量保留 |
