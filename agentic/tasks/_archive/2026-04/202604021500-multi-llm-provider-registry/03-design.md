# 方案设计：多 LLM Provider Registry（阶段 1）

## 文档信息

- Task ID: 202604021500-multi-llm-provider-registry
- 任务级别: A 级
- 日期: 2026-04-02

## 设计概要

引入 `ProviderRegistry` 作为多 LLM provider 的注册中心，改造 `Engine` 构造函数接受 Registry 而非单一 provider，使 5 个子组件（AgentLoop、Planner、Synthesizer、Evaluator、SessionRelay）可各自绑定不同的 provider+model 组合。

## 核心设计

### 1. ProviderRegistry

**新文件**：`pkg/agent/provider_registry.go`

```go
// ProviderEntry 是一个已注册的 provider 实例及其元数据。
type ProviderEntry struct {
    Name     string             // 唯一标识，如 "deepseek", "openai", "claude"
    Provider CompletionProvider // 实际 provider 实例
    Model    string             // 默认模型
    Priority int               // 优先级（数字越小越优先）
}

// ProviderRegistry 管理多个 LLM provider。
type ProviderRegistry struct {
    mu       sync.RWMutex
    entries  map[string]*ProviderEntry
    // 组件级绑定：component → provider name
    bindings map[string]string  // key: "loop", "planner", "synthesizer", "evaluator", "relay"
    defaultProvider string      // 默认 provider 名称
}

func NewProviderRegistry() *ProviderRegistry

// 注册一个 provider
func (r *ProviderRegistry) Register(entry ProviderEntry) error

// 获取指定 provider
func (r *ProviderRegistry) Get(name string) (*ProviderEntry, error)

// 获取指定组件绑定的 provider（fallback 到 default）
func (r *ProviderRegistry) ForComponent(component string) (*ProviderEntry, error)

// 设置组件绑定
func (r *ProviderRegistry) SetBinding(component, providerName string) error

// 获取所有绑定
func (r *ProviderRegistry) Bindings() map[string]string

// 列出所有已注册的 provider
func (r *ProviderRegistry) List() []ProviderEntry

// 设置默认 provider
func (r *ProviderRegistry) SetDefault(name string) error
```

**组件名称常量**：

```go
const (
    ComponentLoop        = "loop"
    ComponentPlanner     = "planner"
    ComponentSynthesizer = "synthesizer"
    ComponentEvaluator   = "evaluator"
    ComponentRelay       = "relay"
)

var AllComponents = []string{
    ComponentLoop, ComponentPlanner, ComponentSynthesizer,
    ComponentEvaluator, ComponentRelay,
}
```

### 2. Engine 构造函数改造

**变更**：`pkg/agent/engine.go`

```go
// 旧签名（保留为兼容入口）
func NewEngine(llm CompletionProvider, model string, executor ToolExecutor,
    store *SessionStore, cfg config.AgentConfig) *Engine {
    reg := NewProviderRegistry()
    reg.Register(ProviderEntry{
        Name: llm.Name(), Provider: llm, Model: model, Priority: 0,
    })
    reg.SetDefault(llm.Name())
    return NewEngineWithRegistry(reg, executor, store, cfg)
}

// 新签名（多 provider 入口）
func NewEngineWithRegistry(registry *ProviderRegistry, executor ToolExecutor,
    store *SessionStore, cfg config.AgentConfig) *Engine {
    events := newBroadcaster()
    contextMgr := NewContextManager(cfg.TokenBudget)
    // ... 其余初始化不变 ...

    // 各组件从 registry 获取各自的 provider
    loopEntry, _     := registry.ForComponent(ComponentLoop)
    plannerEntry, _  := registry.ForComponent(ComponentPlanner)
    synthEntry, _    := registry.ForComponent(ComponentSynthesizer)
    relayEntry, _    := registry.ForComponent(ComponentRelay)

    loop := NewAgentLoop(loopEntry.Provider, loopEntry.Model, registry, executor, ...)
    e := &Engine{
        planner:     NewPlanner(plannerEntry.Provider, plannerEntry.Model),
        synthesizer: NewSynthesizer(synthEntry.Provider, synthEntry.Model),
        relay:       NewSessionRelay(store, relayEntry.Provider, relayEntry.Model),
        registry:    registry,  // Engine 持有 registry 引用
        // ...
    }
    if cfg.EnableEvaluation {
        evalEntry, _ := registry.ForComponent(ComponentEvaluator)
        e.evaluator = NewEvaluator(evalEntry.Provider, evalEntry.Model)
    }
    return e
}
```

**向后兼容**：旧的 `NewEngine(llm, model, ...)` 签名保留，内部自动创建单 provider 的 Registry，对现有调用者完全透明。

### 3. 配置扩展

**变更**：`internal/config/config.go`

```go
type GenerationConfig struct {
    // 现有字段保留（向后兼容）
    ExecutorMode        string        `env:"GENERATION_EXECUTOR_MODE" envDefault:"api"`
    DefaultProvider     string        `env:"GENERATION_DEFAULT_PROVIDER" envDefault:"auto"`
    DefaultModel        string        `env:"GENERATION_DEFAULT_MODEL" envDefault:"deepseek-chat"`
    DeepSeekBaseURL     string        `env:"DEEPSEEK_BASE_URL" ...`
    DeepSeekAPIKey      string        `env:"DEEPSEEK_API_KEY" ...`
    // ... 保留所有 DeepSeek 字段 ...

    // 新增：组件级 provider 绑定
    LoopProvider        string `env:"AGENT_LOOP_PROVIDER" envDefault:""`
    LoopModel           string `env:"AGENT_LOOP_MODEL" envDefault:""`
    PlannerProvider     string `env:"AGENT_PLANNER_PROVIDER" envDefault:""`
    PlannerModel        string `env:"AGENT_PLANNER_MODEL" envDefault:""`
    SynthesizerProvider string `env:"AGENT_SYNTHESIZER_PROVIDER" envDefault:""`
    SynthesizerModel    string `env:"AGENT_SYNTHESIZER_MODEL" envDefault:""`
    EvaluatorProvider   string `env:"AGENT_EVALUATOR_PROVIDER" envDefault:""`
    EvaluatorModel      string `env:"AGENT_EVALUATOR_MODEL" envDefault:""`
    RelayProvider       string `env:"AGENT_RELAY_PROVIDER" envDefault:""`
    RelayModel          string `env:"AGENT_RELAY_MODEL" envDefault:""`
}

// ComponentBinding 返回指定组件的 provider+model 配置（空字符串表示使用默认）
func (c GenerationConfig) ComponentBinding(component string) (provider, model string)
```

**设计选择**：使用环境变量而非 JSON 配置文件，与现有 `env` tag 体系一致。空字符串表示使用 DefaultProvider/DefaultModel，无需改配置即可正常启动。

### 4. Router 层改造

**变更**：`pkg/api/router.go`

```go
func (r *Router) registerV1Routes(rg *gin.RouterGroup) {
    // ...
    if r.neo4jClient != nil {
        // 创建 ProviderRegistry
        providerRegistry := agent.NewProviderRegistry()

        // 注册 DeepSeek provider
        if r.cfg.Generation.HasDeepSeekCredentials() {
            llmProvider := generationruntime.NewDeepSeekClient(r.cfg.Generation)
            if llmProvider.Available() {
                providerRegistry.Register(agent.ProviderEntry{
                    Name:     "deepseek",
                    Provider: agentLLMAdapter{llmProvider},
                    Model:    r.cfg.Generation.DefaultModel,
                    Priority: 0,
                })
            }
        }

        // 未来：注册更多 provider
        // if r.cfg.Generation.HasOpenAICredentials() { ... }

        if providerRegistry.Len() == 0 {
            return  // 无可用 provider
        }
        providerRegistry.SetDefault("deepseek")

        // 应用组件绑定配置
        for _, comp := range agent.AllComponents {
            if p, m := r.cfg.Generation.ComponentBinding(comp); p != "" {
                providerRegistry.SetBinding(comp, p)
                // 如果还指定了 model，更新对应 entry 的 model（或创建 alias entry）
            }
        }

        // 创建 Engine
        agentEngine := agent.NewEngineWithRegistry(
            providerRegistry, neo4jExecutor, sessionStore, r.cfg.Agent,
        )
        // ...
    }
}
```

### 5. API 端点

**变更**：`pkg/api/agent/handler.go`

新增 3 个端点：

```
GET  /agent/providers           — 列出所有已注册的 provider
GET  /agent/provider-bindings   — 获取组件→provider 绑定关系
PUT  /agent/provider-bindings   — 修改组件→provider 绑定
```

#### GET /agent/providers 响应

```json
{
  "providers": [
    {
      "name": "deepseek",
      "model": "deepseek-chat",
      "available": true,
      "supports_tool_use": true,
      "supports_streaming": true,
      "priority": 0
    }
  ],
  "default": "deepseek"
}
```

#### GET /agent/provider-bindings 响应

```json
{
  "bindings": {
    "loop": { "provider": "deepseek", "model": "deepseek-chat" },
    "planner": { "provider": "deepseek", "model": "deepseek-chat" },
    "synthesizer": { "provider": "deepseek", "model": "deepseek-chat" },
    "evaluator": { "provider": "deepseek", "model": "deepseek-chat" },
    "relay": { "provider": "deepseek", "model": "deepseek-chat" }
  },
  "default_provider": "deepseek"
}
```

#### PUT /agent/provider-bindings 请求

```json
{
  "loop": "deepseek",
  "planner": "deepseek",
  "synthesizer": "deepseek"
}
```

**注意**：运行时修改绑定只影响**新创建的 session**，不影响已运行中的 session。这避免了并发安全问题 — Registry 的绑定表更新是原子的（`sync.RWMutex`），但 Engine 的子组件不会热替换，只在下次 session 初始化时从 Registry 读取最新绑定。

### 6. GetConfigHandler 扩展

改造现有 `GET /agent/config` 端点，在响应中增加 `providers` 和 `bindings` 字段：

```json
{
  "agent": { ... },
  "generation": { ... },
  "feature_flags": { ... },
  "providers": [ ... ],
  "bindings": { ... }
}
```

### 7. 前端改造

**变更**：Agent 工作台 LLM 配置页面

当前是一个只读的 LLM Provider 卡片。改造为：

1. **Provider 列表区域**：展示所有已注册的 provider，每个显示 name、model、available、能力标签（tool_use/streaming）
2. **组件绑定区域**：5 行表格，每行一个组件（Loop/Planner/Synthesizer/Evaluator/Relay），下拉框选择该组件使用的 provider
3. **保存按钮**：调用 `PUT /agent/provider-bindings` 更新绑定

### 8. 子代理 Provider 策略

子代理默认继承父代理的 provider 绑定。`SpawnChild` 改为从 Engine 的 Registry 获取 provider：

```go
func (e *Engine) SpawnChild(ctx context.Context, ...) (*SubAgent, error) {
    // 从 registry 获取 loop 组件的 provider
    loopEntry, _ := e.registry.ForComponent(ComponentLoop)
    childLoop := NewAgentLoop(
        loopEntry.Provider, loopEntry.Model,
        childRegistry, childExecutor, ...)
}
```

## 变更点清单

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `pkg/agent/provider_registry.go` | **新建** | ProviderRegistry 核心实现 |
| `pkg/agent/provider_registry_test.go` | **新建** | Registry 单元测试 |
| `pkg/agent/engine.go` | 重构 | 新增 `NewEngineWithRegistry`，`Engine` 新增 `registry` 字段 |
| `pkg/agent/subagent.go` | 小改 | 从 registry 获取 provider |
| `internal/config/config.go` | 扩展 | 新增组件绑定配置字段 |
| `pkg/api/router.go` | 重构 | 创建 Registry + 注册 provider |
| `pkg/api/agent/handler.go` | 扩展 | 新增 3 个 API 端点，扩展 GetConfig |
| 前端 LLM 配置页面 | 重构 | 多 provider 列表 + 组件绑定管理 |

## 兼容性影响

- **向后兼容**：`NewEngine(llm, model, ...)` 签名保留，单 provider 场景无需改配置
- **API 兼容**：`GET /agent/config` 保留现有字段，新增字段为增量添加
- **配置兼容**：新增的环境变量全部有默认空值，不填时使用 DefaultProvider

## 回滚方案

1. 回退 `engine.go`，移除 `NewEngineWithRegistry`，恢复 `NewEngine` 为唯一入口
2. 回退 `router.go`，恢复直接创建单 provider
3. 删除 `provider_registry.go`
4. 回退配置和 API handler 变更

由于 `NewEngine` 签名不变，回滚不影响任何外部调用方。

## 验证方案

1. 单元测试：ProviderRegistry 的 Register/Get/ForComponent/SetBinding/List
2. 集成测试：单 provider 配置向后兼容（现有测试不退化）
3. 编译检查：`go build ./...`
4. API 验证：`GET /agent/providers`、`GET /agent/provider-bindings`
5. 前端验证：工作台展示多 provider 列表和组件绑定
