# 交付总结与闭环：多 LLM Provider Registry（阶段 1）

## 文档信息

- Task ID: 202604021500-multi-llm-provider-registry
- 日期: 2026-04-02

## 变更说明

### 改了什么

引入 `ProviderRegistry` 多 LLM provider 注册中心，使 Engine 的 5 个子组件（AgentLoop、Planner、Synthesizer、Evaluator、SessionRelay）可各自绑定不同的 provider+model 组合。

### 为什么这么改

当前 Engine 绑定单一 LLM provider，所有组件共用同一个模型。这限制了在不同场景下使用最优模型的能力（例如用便宜模型做规划、用强模型做综合分析）。本次是多 LLM 路线图的阶段 1，为后续的 Per-Tool 路由和上下文共享层打基础。

### 改动了哪些文件

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `pkg/agent/provider_registry.go` | 新建 | ProviderRegistry 核心实现（189 行） |
| `pkg/agent/provider_registry_test.go` | 新建 | 10 个单元测试 |
| `pkg/agent/engine.go` | 重构 | 新增 `NewEngineWithRegistry`，Engine 持有 registry 引用 |
| `pkg/agent/subagent.go` | 小改 | 子代理从 registry 获取 provider |
| `internal/config/config.go` | 扩展 | 10 个组件绑定配置字段 + `ComponentBinding()` 方法 |
| `pkg/api/router.go` | 重构 | 创建 Registry + 注册 provider + 应用绑定 |
| `pkg/api/agent/handler.go` | 扩展 | 3 个新 API 端点 + GetConfig 扩展 |
| `web/app/src/lib/api.ts` | 扩展 | 新类型定义 + 3 个 API 方法 |
| `web/app/src/app/(dashboard)/agent-workbench/llm/page.tsx` | 重构 | 新增 Provider 列表和组件绑定管理 UI |

### 接口变更

新增 API 端点：
- `GET /agent/providers` — 列出已注册 provider
- `GET /agent/provider-bindings` — 获取组件绑定
- `PUT /agent/provider-bindings` — 修改组件绑定

`GET /agent/config` 响应扩展：新增 `providers`、`bindings`、`default_provider` 字段。

### 配置变更

新增 10 个环境变量（全部可选，默认为空表示使用默认 provider）：
- `AGENT_LOOP_PROVIDER` / `AGENT_LOOP_MODEL`
- `AGENT_PLANNER_PROVIDER` / `AGENT_PLANNER_MODEL`
- `AGENT_SYNTHESIZER_PROVIDER` / `AGENT_SYNTHESIZER_MODEL`
- `AGENT_EVALUATOR_PROVIDER` / `AGENT_EVALUATOR_MODEL`
- `AGENT_RELAY_PROVIDER` / `AGENT_RELAY_MODEL`

### 回滚预案

移除 `provider_registry.go`，恢复 `engine.go` 的 `NewEngine` 为唯一入口，恢复 `router.go` 的直接 provider 创建。`NewEngine` 签名未变，回滚不影响外部调用方。

## 闭环验收

| 验收项 | 状态 | 证据 |
|--------|------|------|
| ProviderRegistry 支持 Register/Get/ForComponent/SetBinding/List | 通过 | 10 个单元测试全部 PASS |
| Engine 5 个子组件可分别绑定不同 provider | 通过 | `NewEngineWithRegistry` 按组件从 Registry 获取 |
| 单 provider 配置向后兼容 | 通过 | `NewEngine` 签名不变，内部自动创建 Registry |
| 前端展示多 provider 列表 | 通过 | LLM 页面新增 Providers 卡片 |
| 前端支持修改组件绑定 | 通过 | ComponentBindingRow 下拉框 + PUT API |
| 3 个新 API 端点 | 通过 | handler.go 中注册和实现 |
| 编译通过 | 通过 | `go build ./...` 成功 |
| 现有测试不退化 | 通过 | 所有 agent 包测试 PASS |
| 前端类型检查通过 | 通过 | `npx tsc --noEmit` 成功 |

### 遗留问题

无。

### 后续待办

- **阶段 2**：Per-Tool LLM 路由 — 工具维度选择不同 LLM
- **阶段 3**：上下文共享层 — 统一消息中间表示
- 接入实际的新 provider（如 OpenAI、Claude）时需在 router.go 中添加注册逻辑
