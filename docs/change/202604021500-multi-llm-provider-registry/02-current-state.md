# 现状分析：多 LLM Provider Registry（阶段 1）

## 文档信息

- Task ID: 202604021500-multi-llm-provider-registry
- 日期: 2026-04-02

## 当前架构总览

```
┌─────────────────────────────────────────────────────┐
│                    router.go                         │
│  llmProvider = NewDeepSeekClient(cfg)                │
│  agentEngine = NewEngine(agentLLMAdapter{llmProvider}, model, ...)  │
└─────────────────────────┬───────────────────────────┘
                          │ 单一 CompletionProvider
                          ▼
┌─────────────────────────────────────────────────────┐
│                    Engine                            │
│  ┌──────────┐ ┌────────────┐ ┌───────────┐          │
│  │ Planner  │ │Synthesizer │ │ Evaluator │  ← 全部同一 llm │
│  │ (llm,m)  │ │ (llm,m)    │ │ (llm,m)   │          │
│  └──────────┘ └────────────┘ └───────────┘          │
│  ┌──────────────────┐  ┌──────────────┐             │
│  │   AgentLoop      │  │ SessionRelay │  ← 同一 llm │
│  │   (llm,m,...)    │  │ (store,llm,m)│             │
│  └──────────────────┘  └──────────────┘             │
└─────────────────────────────────────────────────────┘
```

## 关键代码路径

### 1. Provider 创建（`pkg/api/router.go:530-566`）

```go
// 仅创建 DeepSeek，无其他 provider
var llmProvider generationruntime.CompletionProvider
if r.cfg.Generation.HasDeepSeekCredentials() {
    llmProvider = generationruntime.NewDeepSeekClient(r.cfg.Generation)
}
// 通过 agentLLMAdapter 适配后传入 Engine
agentEngine := agent.NewEngine(agentLLMAdapter{llmProvider}, llmModel, ...)
```

**问题**：硬编码 DeepSeek 为唯一 provider，无注册/发现机制。

### 2. Engine 构造（`pkg/agent/engine.go:72-139`）

```go
func NewEngine(llm CompletionProvider, model string, ...) *Engine {
    loop := NewAgentLoop(llm, model, ...)           // 行 106
    // ...
    e := &Engine{
        planner:     NewPlanner(llm, model),         // 行 121
        synthesizer: NewSynthesizer(llm, model),     // 行 123
        relay:       NewSessionRelay(store, llm, model), // 行 124
    }
    if cfg.EnableEvaluation {
        e.evaluator = NewEvaluator(llm, model)       // 行 136
    }
}
```

**问题**：同一个 `llm` 实例分发给所有 5 个子组件，无法差异化配置。

### 3. AgentLoop 模式自动选择（`pkg/agent/loop.go:114-139`）

```go
func (l *AgentLoop) SupportsNativeToolUse() bool {
    if chatLLM, ok := l.llm.(ChatCompletionProvider); ok {
        return chatLLM.SupportsToolUse()
    }
    return false
}
```

**设计优点**：通过接口类型断言实现能力检测，与具体 provider 解耦。这个机制在多 provider 场景下依然有效。

### 4. 子代理 Provider 继承（`pkg/agent/subagent.go:97-101`）

```go
childLoop := NewAgentLoop(
    e.loop.llm,    // 直接继承父 LLM
    e.loop.model,  // 继承父 model
    childRegistry, childExecutor, ...)
```

**问题**：子代理无法使用不同的 provider。

### 5. 适配器层（`pkg/api/router.go:45-79`）

`agentLLMAdapter` 将 `generation.CompletionProvider` 适配为 `agent.CompletionProvider`，通过类型断言自动检测 `FunctionCallingProvider` 和 `StreamingFunctionCallingProvider` 能力。

**设计优点**：适配器模式解耦了 agent 和 generation 包的接口差异。新 provider 只需实现 generation 包的接口即可自动适配。

### 6. 配置结构（`internal/config/config.go:64-74`）

```go
type GenerationConfig struct {
    DefaultProvider     string  // "auto" / "deepseek" / "rule-based"
    DefaultModel        string  // "deepseek-chat"
    DeepSeekBaseURL     string
    DeepSeekAPIKey      string
    // ... 全部 DeepSeek 专属字段
}
```

**问题**：配置结构硬编码 DeepSeek 字段，无法声明其他 provider。

## Provider 接口层级

```
CompletionProvider                    // 基础：Name(), Available(), Complete()
    └── ChatCompletionProvider        // 扩展：ChatComplete(), SupportsToolUse()
            └── StreamingChatCompletionProvider  // 流式：ChatCompleteStream(), SupportsStreaming()
```

这个三层接口设计是好的，每层增量扩展，通过类型断言检测能力。多 provider 场景下不同 provider 可以实现不同层级的接口。

## 已有的扩展基础

| 基础设施 | 说明 | 可复用性 |
|----------|------|----------|
| `agentLLMAdapter` | generation→agent 接口适配 | 高，直接复用 |
| `SupportsToolUse()` / `SupportsStreaming()` | 能力检测机制 | 高，多 provider 自动适配 |
| `ResolveProvider()` | provider 名称解析 | 中，需扩展 |
| `DefaultModelFor()` | 模型名称解析 | 中，需扩展 |
| `ToolRegistry` | 工具注册中心 | 高，可参考模式 |
| Feature Flags | 运行时开关 | 高，可控制 provider 切换 |

## 当前限制总结

| 限制 | 位置 | 影响 |
|------|------|------|
| Engine 单 provider 绑定 | `engine.go:72` | 所有组件必须用同一模型 |
| 配置硬编码 DeepSeek | `config.go:64-74` | 无法声明其他 provider |
| Router 硬编码创建 | `router.go:532-534` | 只能创建 DeepSeek |
| 子代理继承父 provider | `subagent.go:97` | 无法为子代理选不同模型 |
| 无 provider 列表 API | — | 前端无法展示/管理多 provider |
| Orchestrator 硬编码 DeepSeek | `orchestrator.go:39-46` | Generation 只走 DeepSeek |

## 与本次需求相关的上下游

- **上游**：工作台 LLM 配置页面（阶段 0 已完成，当前只读展示单 provider）
- **下游**：Per-Tool LLM 路由（阶段 2，依赖本次的 Registry）、上下文共享层（阶段 3）
- **平级**：安全分类器（`safety.go`）和权限系统（`permission.go`）— 与 provider 选择无耦合
