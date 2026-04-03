# 方案设计：上下文共享层（阶段 3）

## 文档信息

- Task ID: 202604031000-context-sharing-layer
- 任务级别: A 级
- 日期: 2026-04-03

## 设计概要

扩展 ProviderEntry 携带 context window 元数据，升级 TokenTracker 支持 per-provider 追踪，让 ContextWindowManager 动态感知当前活跃 provider 的窗口大小。

## 核心设计

### 1. ProviderEntry 扩展

**变更**：`pkg/agent/provider_registry.go`

```go
type ProviderEntry struct {
    Name              string             `json:"name"`
    Provider          CompletionProvider `json:"-"`
    Model             string             `json:"model"`
    Priority          int                `json:"priority"`
    ContextWindowSize int                `json:"context_window_size"` // 新增
}
```

注册时声明窗口大小。如果为 0，使用 DefaultContextWindowConfig 的默认值。

### 2. TokenTracker 扩展

**变更**：`pkg/agent/token_tracker.go`

```go
type TokenTracker struct {
    mu          sync.Mutex
    lastUsage   *TokenUsage
    lastProvider string            // 新增：最后一次调用的 provider
    totalInput  int
    totalOutput int
    byProvider  map[string]*ProviderTokenStats  // 新增：per-provider 统计
}

type ProviderTokenStats struct {
    TotalInput  int `json:"total_input"`
    TotalOutput int `json:"total_output"`
    CallCount   int `json:"call_count"`
}
```

新增方法：
- `UpdateWithProvider(provider string, usage TokenUsage)` — 记录时标注 provider
- `LastProvider() string` — 返回最后使用的 provider
- `ByProvider() map[string]*ProviderTokenStats` — 返回 per-provider 统计快照
- `ProviderStats(name string) *ProviderTokenStats` — 查询单个 provider 的统计

向后兼容：`Update` 和 `UpdateFromCounts` 保留不变，内部使用空 provider 名。

### 3. ContextWindowManager 动态窗口

**变更**：`pkg/agent/context_window.go`

当前 `ContextWindowManager.cfg.ContextWindowSize` 是固定值。改为支持动态获取：

```go
type ContextWindowManager struct {
    mu                  sync.Mutex
    cfg                 ContextWindowConfig   // 默认配置
    tracker             *TokenTracker
    registry            *ProviderRegistry     // 新增：用于查询 provider 的窗口大小
    consecutiveFailures int
    strategies          []CompactStrategy
}
```

`EffectiveWindowSize()` 改为优先使用当前活跃 provider 的窗口大小：

```go
func (m *ContextWindowManager) EffectiveWindowSize() int {
    windowSize := m.cfg.ContextWindowSize  // 默认
    if m.registry != nil {
        providerName := m.tracker.LastProvider()
        if providerName != "" {
            if entry, err := m.registry.Get(providerName); err == nil && entry.ContextWindowSize > 0 {
                windowSize = entry.ContextWindowSize
            }
        }
    }
    return windowSize - m.cfg.ReservedOutputTokens
}
```

### 4. Loop 传递 Provider 信息

**变更**：`pkg/agent/loop.go`

在 LLM 调用返回后，使用 `UpdateWithProvider` 而非 `UpdateFromCounts`：

```go
// 之前
l.tokenTracker.UpdateFromCounts(result.PromptTokens, result.CompletionTokens)

// 之后
l.tokenTracker.UpdateWithProvider(l.llm.Name(), TokenUsage{
    InputTokens: result.PromptTokens, OutputTokens: result.CompletionTokens,
})
```

### 5. API 扩展

**变更**：`pkg/api/agent/handler.go`

在 `GET /agent/config` 响应中新增 `token_stats` 字段：

```json
{
  "token_stats": {
    "by_provider": {
      "deepseek": { "total_input": 5000, "total_output": 2000, "call_count": 10 }
    },
    "total_input": 5000,
    "total_output": 2000
  }
}
```

### 6. 前端展示

在 LLM 配置页面的 Provider 列表中，每个 provider 旁边显示 token 使用量和窗口大小。

## 变更点清单

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `pkg/agent/provider_registry.go` | 小改 | ProviderEntry 新增 ContextWindowSize 字段 |
| `pkg/agent/token_tracker.go` | 扩展 | Per-provider 追踪 |
| `pkg/agent/token_tracker_test.go` | 扩展 | 新增 per-provider 测试 |
| `pkg/agent/context_window.go` | 重构 | 动态窗口大小 + registry 引用 |
| `pkg/agent/context_window_test.go` | 扩展 | 动态窗口测试 |
| `pkg/agent/loop.go` | 小改 | 使用 UpdateWithProvider |
| `pkg/api/router.go` | 小改 | 注册时声明 ContextWindowSize |
| `pkg/api/agent/handler.go` | 扩展 | token_stats 在 config API |
| 前端 LLM 页面 | 扩展 | token 统计展示 |
| `web/app/src/lib/api.ts` | 扩展 | 新类型 |

## 兼容性

- `TokenTracker.Update/UpdateFromCounts` 保留不变，`byProvider` 使用空 key
- `ContextWindowManager` 无 registry 时 fallback 到默认 cfg
- `ProviderEntry.ContextWindowSize = 0` 表示使用默认值

## 回滚方案

移除 `byProvider` 字段和 `registry` 引用，恢复 `EffectiveWindowSize` 为固定值。
