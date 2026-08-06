# 需求分析：Per-Tool LLM 路由（阶段 2）

## 文档信息

- Task ID: 202604021600-per-tool-llm-routing
- 任务级别: A 级
- 日期: 2026-04-02

## 需求背景

阶段 1 完成了 ProviderRegistry 和组件级 provider 绑定（Loop/Planner/Synthesizer/Evaluator/Relay 可各自使用不同模型）。但工具级别仍无法差异化 — 所有工具共用同一个 provider。

当前仅 `generate_with_template` 工具内部直接调用 LLM（通过 `GenerationDeps.LLM`），其他 26 个工具是纯查询。但随着工具生态扩展（如代码生成、文档摘要），需要支持不同工具使用不同模型。

## 目标

1. **路由表**：在 ProviderRegistry 中新增 tool → provider 路由映射
2. **动态注入**：工具执行时，通过 context 或中间件动态注入正确的 provider
3. **LLMAware 接口**：定义可选接口 `LLMAwareTool`，让需要 LLM 的工具能接收动态 provider
4. **API + 前端**：路由表可通过 API 和前端管理

## 非目标

- 上下文共享层 / 消息格式统一（阶段 3）
- 同一工具调用中使用多个 provider
- 自动路由推荐（基于工具特征的智能选择）

## 影响范围

| 文件/模块 | 变更类型 | 说明 |
|-----------|----------|------|
| `pkg/agent/provider_registry.go` | 扩展 | 新增 tool routing 方法 |
| `pkg/agent/tool.go` | 扩展 | 新增 `LLMAwareTool` 可选接口 |
| `pkg/agent/loop.go` | 小改 | dispatchTool 前查路由 |
| `pkg/agent/tools/generation.go` | 小改 | GenerateWithTemplateTool 实现 LLMAwareTool |
| `pkg/api/agent/handler.go` | 扩展 | 路由表 API |
| 前端 LLM 页面 | 扩展 | 路由表管理 UI |

## 验收标准

1. ProviderRegistry 支持 tool→provider 路由映射的 CRUD
2. `generate_with_template` 可通过路由表使用不同于默认的 provider
3. 非 LLM 工具不受影响
4. API：`GET/PUT /agent/tool-routes`
5. 前端展示路由表并支持修改
6. 编译通过、现有测试不退化
