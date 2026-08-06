# 需求分析：市面主流 LLM Provider 全接入

## 文档信息

- Task ID: 202604031100-multi-provider-integration
- 任务级别: A 级
- 日期: 2026-04-03

## 需求背景

ProviderRegistry 框架已就绪（阶段 1-3），但当前只有 DeepSeek 一个实际 provider。用户需要接入市面上所有主流中外 AI，包括自定义的本地自部署模型。

## 目标 Provider 清单

### OpenAI 兼容格式（共用一个 Client）

| Provider | Base URL | 说明 |
|----------|----------|------|
| OpenAI | api.openai.com | GPT-4o, GPT-4-turbo, o1, o3 等 |
| DeepSeek | api.deepseek.com | DeepSeek-Chat, DeepSeek-Coder |
| Qwen (通义千问) | dashscope.aliyuncs.com/compatible-mode | Qwen-Max, Qwen-Plus, Qwen-Turbo |
| MiniMax | api.minimax.chat | abab6.5s, MiniMax-Text-01 |
| GLM (智谱清言) | open.bigmodel.cn/api/paas | GLM-4, GLM-4-Flash |
| 本地部署 | 自定义 | vLLM, Ollama, LocalAI, text-generation-webui 等 |

**关键洞察**：以上所有 provider 都兼容 OpenAI `/v1/chat/completions` API 格式（包括 tool_calls）。将现有 DeepSeek 客户端泛化为通用 OpenAI 兼容客户端即可全部覆盖。

### 非 OpenAI 格式

| Provider | 说明 |
|----------|------|
| Claude (Anthropic) | Messages API，content blocks 格式，与 OpenAI 格式不同 |

## 设计策略

1. **OpenAICompatibleClient**：泛化 DeepSeek 客户端，参数化 name/baseURL/apiKey/model
2. **AnthropicClient**：新建，实现 Anthropic Messages API
3. **配置体系**：每个 provider 通过 `PROVIDER_<NAME>_*` 环境变量声明
4. **自动注册**：router.go 中遍历配置，有凭证的 provider 自动注册到 ProviderRegistry

## 验收标准

1. 通用 OpenAI 兼容 Client 支持任意 base URL + API key
2. Claude Provider 实现 Messages API + tool_use
3. 预配置 6 个 provider（OpenAI/DeepSeek/Qwen/MiniMax/GLM/Claude）
4. 自定义 provider 通过 `CUSTOM_LLM_*` 环境变量接入
5. 编译通过、现有测试不退化
6. 前端展示所有已配置的 provider
