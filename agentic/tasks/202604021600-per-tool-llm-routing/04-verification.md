# 部署与验证：Per-Tool LLM 路由（阶段 2）

## 文档信息

- Task ID: 202604021600-per-tool-llm-routing
- 日期: 2026-04-02

## 构建检查

- `go build ./...` — 通过
- `npx tsc --noEmit` — 通过

## 单元测试

`go test ./pkg/agent/ -v -count=1` — 全部通过

### 新增测试（4 个）

| 测试名 | 验证内容 | 结果 |
|--------|----------|------|
| TestProviderRegistry_ForTool | 工具路由查询 + fallback 到默认 | PASS |
| TestProviderRegistry_SetToolRouteNotRegistered | 路由到未注册 provider 返回错误 | PASS |
| TestProviderRegistry_RemoveToolRoute | 移除路由后 fallback 到默认 | PASS |
| TestProviderRegistry_ToolRoutes | 路由快照正确 | PASS |

### 现有测试（无退化）

所有 agent 包测试继续通过。
