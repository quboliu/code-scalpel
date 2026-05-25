# 现状分析：上下文共享层（阶段 3）

## 文档信息

- Task ID: 202604031000-context-sharing-layer
- 日期: 2026-04-03

## 当前架构限制

### 1. ContextWindowConfig — 单一窗口大小

```go
// context_window.go:37-46
func DefaultContextWindowConfig() ContextWindowConfig {
    return ContextWindowConfig{
        ContextWindowSize: 200_000,  // 硬编码，不区分 provider
        ReservedOutputTokens: 20_000,
        ...
    }
}
```

不同模型实际窗口大小差异巨大：DeepSeek 128K、Claude 200K、GPT-4 128K。

### 2. TokenTracker — 全局累计

```go
// token_tracker.go:20-25
type TokenTracker struct {
    lastUsage   *TokenUsage  // 不知道是哪个 provider 的
    totalInput  int          // 全部 provider 混在一起
    totalOutput int
}
```

无法按 provider 审计成本或检测某个 provider 是否接近上下文溢出。

### 3. ContextWindowManager — 不感知 Provider 切换

`ShouldCompact()` 使用 `tracker.LastContextTokens()` 判断窗口占用，但如果组件 A 用 DeepSeek（128K），组件 B 用 Claude（200K），同样的 token 数在不同 provider 下阈值完全不同。

### 4. SummarizeStrategy — 固定 LLM

```go
// compact.go:106-115
type SummarizeStrategy struct {
    LLM   CompletionProvider  // 构造时注入，固定不变
    Model string
}
```

如果主循环切换了 provider，摘要仍用旧的 LLM。

## 已有的扩展基础

- `ProviderEntry` 已有 `Name`、`Model` 字段，可扩展 `ContextWindowSize`
- `TokenTracker` 结构简单，可安全扩展
- `ContextWindowManager` 的 `cfg` 可改为动态获取
