# 需求分析：上下文共享层（阶段 3）

## 文档信息

- Task ID: 202604031000-context-sharing-layer
- 任务级别: A 级
- 日期: 2026-04-03

## 需求背景

阶段 1-2 完成了 Provider Registry 和 Per-Tool LLM 路由，Engine 的各组件和工具可以使用不同的 provider。但上下文管理层仍假设单一模型：
- `ContextWindowConfig` 硬编码 200K 窗口大小
- `TokenTracker` 全局累计，不区分 provider
- Compact 策略的 `SummarizeStrategy` 使用固定的 LLM 实例

当多个 provider 共存时，不同模型有不同的 context window 大小和 tokenizer，需要按 provider 分别管理。

## 目标

1. **Per-Provider ContextWindowConfig**：每个 provider 注册时声明自己的 context window 大小，ContextWindowManager 按当前活跃 provider 选择正确的窗口配置
2. **Per-Provider TokenTracker**：按 provider 分别追踪 token 使用量，支持审计和成本分析
3. **Provider-Aware Compact**：SummarizeStrategy 使用当前活跃的 provider 执行摘要
4. **前端可见**：工作台展示 per-provider token 使用统计

## 非目标

- 消息格式统一层（当前 agent.Message 已足够抽象，provider 适配在 adapter 层完成）
- Per-Provider 独立消息视图（`perProvider map[string][]Message` — 过度设计，当前场景不需要）
- 跨 provider 的 prompt cache 共享

## 影响范围

| 文件/模块 | 变更类型 | 说明 |
|-----------|----------|------|
| `pkg/agent/provider_registry.go` | 扩展 | ProviderEntry 新增 ContextWindowSize |
| `pkg/agent/token_tracker.go` | 扩展 | Per-provider 追踪 |
| `pkg/agent/context_window.go` | 重构 | 支持动态窗口大小 |
| `pkg/agent/loop.go` | 小改 | 传递 provider 信息给 tracker |
| `pkg/agent/compact.go` | 小改 | SummarizeStrategy provider-aware |
| `pkg/api/agent/handler.go` | 扩展 | token 统计 API |
| 前端 LLM 页面 | 扩展 | token 使用展示 |

## 验收标准

1. ProviderEntry 携带 ContextWindowSize，ContextWindowManager 使用正确的窗口大小
2. TokenTracker 支持按 provider 查询 token 使用
3. GET /agent/config 返回 per-provider token 统计
4. 编译通过、现有测试不退化
