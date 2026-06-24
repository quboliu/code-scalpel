# 交付总结与闭环：Per-Tool LLM 路由（阶段 2）

## 文档信息

- Task ID: 202604021600-per-tool-llm-routing
- 日期: 2026-04-02

## 变更说明

### 改了什么

在 ProviderRegistry 上新增 tool→provider 路由表，通过 `LLMAwareTool` 可选接口实现工具级 LLM 动态注入。`dispatchTool` 在执行工具前自动查路由表并注入对应 provider。

### 为什么这么改

阶段 1 支持了组件级 provider 绑定，但工具级别仍共用同一 provider。`generate_with_template` 是当前唯一直接调用 LLM 的工具，未来会扩展更多 LLM 工具。Per-Tool 路由为不同工具使用不同模型（如用便宜模型做生成、用强模型做分析）提供基础。

### 改动了哪些文件

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `pkg/agent/provider_registry.go` | 扩展 | 新增 toolRoutes + ForTool/SetToolRoute/RemoveToolRoute/ToolRoutes/ToolRouteDetails |
| `pkg/agent/provider_registry_test.go` | 扩展 | 新增 4 个路由测试 |
| `pkg/agent/tool.go` | 扩展 | 新增 LLMAwareTool 和 ProviderUnwrapper 接口 |
| `pkg/agent/loop.go` | 小改 | dispatchTool 注入 + AgentLoop 新增 providerRegistry 字段 + Registry() 方法 |
| `pkg/agent/engine.go` | 小改 | 传递 registry 给 loop |
| `pkg/agent/tools/generation.go` | 小改 | GenerateWithTemplateTool 实现 LLMAwareTool |
| `pkg/api/router.go` | 小改 | agentLLMAdapter 实现 ProviderUnwrapper |
| `pkg/api/agent/handler.go` | 扩展 | 新增 GetToolRoutesHandler + UpdateToolRoutesHandler |
| `web/app/src/lib/api.ts` | 扩展 | 新增 ToolRoutesResponse + API 方法 |
| `web/app/src/app/(dashboard)/agent-workbench/llm/page.tsx` | 扩展 | Tool Routes 卡片 |

### 接口变更

新增 API：
- `GET /agent/tool-routes` — 获取工具路由表 + 可路由工具列表
- `PUT /agent/tool-routes` — 修改工具路由（空值移除路由）

### 回滚预案

移除 LLMAwareTool/ProviderUnwrapper 接口、toolRoutes 字段、dispatchTool 注入逻辑。工具回退到构造时注入的 provider。

## 闭环验收

| 验收项 | 状态 | 证据 |
|--------|------|------|
| ProviderRegistry 支持 tool→provider 路由 CRUD | 通过 | 4 个新测试 PASS |
| generate_with_template 可通过路由使用不同 provider | 通过 | 实现 LLMAwareTool + SetLLMProvider |
| 非 LLM 工具不受影响 | 通过 | 仅 LLMAwareTool 才注入，其他工具跳过 |
| API 端点 | 通过 | GET/PUT /agent/tool-routes |
| 前端展示路由表 | 通过 | Tool Routes 卡片 |
| 编译通过 | 通过 | go build + tsc 成功 |
| 现有测试不退化 | 通过 | 全部 PASS |

### 后续待办

- **阶段 3**：上下文共享层 — 统一消息中间表示 + 按 provider 维护独立视图
- 更多工具实现 LLMAwareTool（随着工具生态扩展）
