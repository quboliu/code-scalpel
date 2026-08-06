# 02 现状分析

## 文档信息

- Task ID: 202606240844-split-router-provider-builder
- 需求标题: 拆分 Router 中的 LLM provider 构建责任
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/router.go`
- 关键服务: `agent.ProviderRegistry`、`generationruntime.*Client`、`agentLLMAdapter`
- 关键页面: 无
- 配置位置: `internal/config/config.go` 的 `GenerationConfig`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/router.go` | HTTP route 注册、服务装配、provider 构建、agent adapter、render proxy | 是 |
| `internal/config/config.go` | Generation provider 配置与组件绑定解析 | 否 |
| `pkg/agent/provider_registry.go` | provider 注册、默认 provider、组件绑定 | 否 |
| `pkg/agent/contextmanager/cache.go` | 注释引用 adapter 所在位置 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
Router.registerV1Routes
  -> 读取 r.cfg.Generation
  -> 在 router.go 内逐个创建 generation provider
  -> 用 agentLLMAdapter 包装为 agent provider
  -> 注册到 agent.ProviderRegistry
  -> 应用组件绑定
  -> 注入 agent Engine、ToolRegistry、GenerationTools、DrawTools、Routine
```

### 2.2 关键调用说明

- provider 顺序目前是 DeepSeek、OpenAI、Claude、Qwen、MiniMax、GLM、custom/self-hosted。
- `firstLLMProvider` 是首个可用 generation provider，供 generation tools 兼容旧依赖。
- `agentLLMAdapter` 把 generation 的 completion/chat/streaming 事件转换为 agent runtime 类型。
- `registerLLMProvider` 目前在 router 文件底部，失败时只记录 warn，不中断 router 构建。

## 3. 当前实现机制

### 3.1 功能行为

- 只有在 `r.neo4jClient != nil` 时才构建统一 agent engine。
- provider 注册必须通过 `agent.ProviderRegistry.Register` 的 native `tool_use` 校验。
- 组件绑定来自 `GenerationConfig.ComponentBinding`，绑定到不存在的 provider 时沿用原逻辑忽略错误。

### 3.2 关键逻辑

- DeepSeek 保留 `DEEPSEEK_*` 兼容凭证读取路径。
- OpenAI/Qwen/MiniMax/GLM/custom 使用 OpenAI-compatible client。
- Claude 使用 Anthropic client。
- custom provider 名称为空时默认为 `custom`。

### 3.3 已有保护/约束

- `agent.ProviderRegistry.Register` 拒绝不支持 `tool_use` 的 provider。
- `agentLLMAdapter` 有编译期接口断言。
- Go 类型系统覆盖 adapter 与 provider interface 的基本兼容。

## 4. 已知问题

- `router.go` 文件过大，非 HTTP 责任过多。
- provider 构建逻辑没有独立测试，后续拆分只能依赖整包测试和人工检查。
- adapter 文件位置误导责任边界，不利于后续拆 agent runtime builder。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `pkg/api`
- `pkg/agent`
- `pkg/generation`

### 5.2 相关接口

- 无公开 HTTP/API 接口变化。

### 5.3 相关配置

- `DeepSeek`、`OpenAI`、`Claude`、`Qwen`、`MiniMax`、`GLM`、`CustomLLM*`
- `LoopProvider`、`SynthesizerProvider`、`EvaluatorProvider`、`RelayProvider`

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- `GenerationConfig` 必须继续提供现有字段与 `ComponentBinding`。
- generation provider constructors 必须保持当前可用性判断语义。

### 6.2 下游影响

- `agent.NewEngine` 继续接收同一个 provider registry。
- generation tools 继续接收首个可用 generation provider。
- draw tools 和 routine 继续通过同一 registry 调用 provider。

## 7. 现状结论

- 当前方案是否满足需求: 运行行为满足，但结构不满足后续治理要求。
- 主要缺口: provider 构建与 adapter 没有从 router 中分离，也缺少独立测试。
- 后续设计重点: 小步迁移，保持同 package unexported 边界，先做 provider/adapter 切片。
