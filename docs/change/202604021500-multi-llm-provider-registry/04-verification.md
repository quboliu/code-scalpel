# 部署与验证：多 LLM Provider Registry（阶段 1）

## 文档信息

- Task ID: 202604021500-multi-llm-provider-registry
- 日期: 2026-04-02

## 构建检查

- `go build ./...` — 通过
- `npx tsc --noEmit` — 通过（前端 TypeScript 类型检查）

## 单元测试

`go test ./pkg/agent/ -v -count=1` — 全部通过

### 新增测试（10 个）

| 测试名 | 验证内容 | 结果 |
|--------|----------|------|
| TestProviderRegistry_RegisterAndGet | 注册后可通过名称获取 | PASS |
| TestProviderRegistry_DuplicateRegister | 重复注册返回错误 | PASS |
| TestProviderRegistry_AutoDefault | 首个注册的自动成为默认 | PASS |
| TestProviderRegistry_ForComponent | 组件绑定查询 + fallback 到默认 | PASS |
| TestProviderRegistry_SetBindingNotRegistered | 绑定到未注册 provider 返回错误 | PASS |
| TestProviderRegistry_Bindings | 绑定快照正确反映显式绑定和默认值 | PASS |
| TestProviderRegistry_List | 列出所有已注册 provider | PASS |
| TestProviderRegistry_Len | 空 registry 和注册后的计数正确 | PASS |
| TestProviderRegistry_EmptyName | 空名称拒绝注册 | PASS |
| TestProviderRegistry_NilProvider | nil provider 拒绝注册 | PASS |

### 现有测试（无退化）

所有现有 agent 包测试继续通过，包括 safety_test、tool_result_manager_test、compact_test、token_tracker_test、tool_orchestration_test、tool_use_summary_test 等。

## 向后兼容验证

`NewEngine(llm, model, executor, store, cfg)` 签名保留不变，内部自动创建单 provider Registry。现有 `router.go` 已改为使用 `NewEngineWithRegistry`，但单 provider 场景行为完全等价。

## 前端验证

前端 TypeScript 类型检查通过。新增的 `ProviderInfo`、`BindingDetail`、`ProvidersResponse`、`ProviderBindingsResponse` 类型与后端 API 响应对齐。LLM 配置页面新增 Provider 列表和组件绑定管理卡片。

## 待实际部署后验证

1. `GET /agent/providers` 返回已注册 provider 列表
2. `GET /agent/provider-bindings` 返回组件绑定详情
3. `PUT /agent/provider-bindings` 修改绑定后新 session 使用新 provider
4. 前端工作台正确渲染 Provider 列表和组件绑定下拉框
