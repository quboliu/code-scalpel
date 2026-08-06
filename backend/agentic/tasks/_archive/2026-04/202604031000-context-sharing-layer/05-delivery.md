# 交付总结与闭环：上下文共享层（阶段 3）

## 文档信息

- Task ID: 202604031000-context-sharing-layer
- 日期: 2026-04-03

## 变更说明

### 改了什么

实现多 LLM 场景下的上下文共享层：
1. ProviderEntry 携带 ContextWindowSize，ContextWindowManager 动态感知活跃 provider 的窗口大小
2. TokenTracker 支持 per-provider 分别追踪 token 使用量
3. Loop 调用 LLM 时标注 provider 名称
4. API 和前端展示 per-provider token 统计和窗口大小

### 为什么这么改

阶段 1-2 实现了多 provider 注册和路由，但上下文管理仍假设单一模型。不同模型 context window 差异巨大（DeepSeek 128K vs Claude 200K），使用错误的窗口大小会导致过早或过晚触发 compact。per-provider token 追踪为成本审计和窗口管理提供基础。

### 改动了哪些文件

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `pkg/agent/provider_registry.go` | 小改 | ProviderEntry/ProviderInfo 新增 ContextWindowSize |
| `pkg/agent/token_tracker.go` | 扩展 | Per-provider 追踪（ProviderTokenStats、UpdateWithProvider、ByProvider） |
| `pkg/agent/token_tracker_test.go` | 扩展 | 2 个新测试 |
| `pkg/agent/context_window.go` | 重构 | 动态窗口大小 + SetProviderRegistry |
| `pkg/agent/engine.go` | 小改 | 传递 registry 给 ContextWindowManager + TokenStats() 方法 |
| `pkg/agent/loop.go` | 小改 | UpdateWithProvider 替代 UpdateFromCounts |
| `pkg/api/router.go` | 小改 | DeepSeek 注册时声明 128K 窗口 |
| `pkg/api/agent/handler.go` | 小改 | GetConfig 返回 token_stats |
| `web/app/src/lib/api.ts` | 扩展 | ProviderTokenStats、TokenStatsResponse 类型 |
| 前端 LLM 页面 | 扩展 | Provider 卡片显示 ctx window + token 使用量 |

### 回滚预案

移除 byProvider/lastProvider 字段，恢复 EffectiveWindowSize 为固定值。

## 闭环验收

| 验收项 | 状态 | 证据 |
|--------|------|------|
| ProviderEntry 携带 ContextWindowSize | 通过 | DeepSeek 注册为 128K |
| ContextWindowManager 使用正确窗口大小 | 通过 | EffectiveWindowSize 优先使用活跃 provider |
| TokenTracker 按 provider 追踪 | 通过 | 2 个新测试 PASS |
| GET /agent/config 返回 token_stats | 通过 | token_stats 包含 by_provider |
| 编译通过 | 通过 | go build + tsc 成功 |
| 现有测试不退化 | 通过 | 全部 PASS |

### 后续待办

- 接入新 Provider 时声明各自的 ContextWindowSize
- 更精确的 tokenizer（按 provider 选择不同的估算算法）
