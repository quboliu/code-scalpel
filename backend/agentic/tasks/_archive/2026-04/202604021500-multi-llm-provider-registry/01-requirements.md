# 需求分析：多 LLM Provider Registry（阶段 1）

## 文档信息

- Task ID: 202604021500-multi-llm-provider-registry
- 任务级别: A 级
- 日期: 2026-04-02

## 需求背景

当前 Agent Engine 采用单一 LLM Provider 全局绑定架构：`NewEngine(llm CompletionProvider, model string, ...)`，同一个 provider 实例传给 AgentLoop、Planner、Synthesizer、Evaluator、SessionRelay 五个组件。这意味着所有环节必须使用同一个模型，无法根据任务特征选择最优模型。

在工作台设计文档（`202604022200-agent-workbench-plan`）中已规划了 4 阶段多 LLM 路线图，阶段 0（LLM 配置只读展示）已完成。本次实施阶段 1：Provider Registry。

## 目标

1. **Provider Registry**：建立统一的 provider 注册/发现/获取机制，支持运行时注册多个 LLM provider
2. **组件级 provider 绑定**：Engine 的 5 个子组件（AgentLoop、Planner、Synthesizer、Evaluator、SessionRelay）可各自绑定不同的 provider+model 组合
3. **配置驱动**：通过配置文件声明多个 provider 及其凭证，以及各组件的 provider 分配
4. **前端可见**：在 Agent 工作台中展示多 provider 配置和组件绑定关系，支持运行时切换

## 非目标

- Per-Tool LLM 路由（阶段 2）
- 上下文共享层 / 统一消息中间表示（阶段 3）
- 新 provider 的实际接入（如 OpenAI、Claude）— 本次只建框架，DeepSeek 作为唯一实际 provider
- 负载均衡 / fallback 链 — 留给后续迭代

## 输入输出

### 输入

- 配置文件中的多 provider 声明（provider 名称、类型、凭证、模型、参数）
- 各组件的 provider 分配配置（哪个组件用哪个 provider）
- 前端的 provider 管理操作

### 输出

- `ProviderRegistry` — 管理多个 provider 实例的注册中心
- 改造后的 `Engine` — 支持组件级 provider 分配
- 扩展的配置结构 — 支持多 provider 声明
- 前端 Provider 管理界面 — 展示配置、支持组件绑定切换
- API 端点 — provider 列表、组件绑定查询/修改

## 影响范围

### 后端

| 文件/模块 | 变更类型 | 说明 |
|-----------|----------|------|
| `pkg/agent/engine.go` | 重构 | Engine 构造函数接受 Registry 而非单一 provider |
| `pkg/agent/loop.go` | 小改 | AgentLoop 从 Registry 获取自己的 provider |
| `pkg/agent/types.go` | 扩展 | 可能新增 Registry 相关接口 |
| `pkg/agent/subagent.go` | 小改 | 子代理 provider 继承/覆盖逻辑 |
| `pkg/api/router.go` | 重构 | 创建 Registry 替代单一 provider 创建 |
| `internal/config/config.go` | 扩展 | 多 provider 配置结构 |
| `pkg/agent/registry.go` | 新建 | ProviderRegistry 核心实现 |

### 前端

| 文件/模块 | 变更类型 | 说明 |
|-----------|----------|------|
| LLM 配置页面 | 重构 | 从只读展示改为多 provider 管理 |
| API 客户端 | 扩展 | 新增 provider 相关 API 调用 |

## 约束条件

1. **向后兼容**：单 provider 场景必须无感知兼容，不需要改配置就能正常启动
2. **前端可配置**：所有 provider 配置和组件绑定必须在前端可见可操作
3. **接口稳定**：`CompletionProvider`、`ChatCompletionProvider`、`StreamingChatCompletionProvider` 三层接口不变
4. **适配器复用**：`agentLLMAdapter` 适配层继续工作，新 provider 只需实现 `generation` 包接口即可自动适配

## 风险点

1. **运行时切换 provider 的线程安全**：Engine 运行中切换组件绑定需要考虑并发
2. **provider 生命周期管理**：HTTP client 复用、连接池、graceful shutdown
3. **凭证安全**：多 provider 的 API key 存储和前端展示脱敏
4. **子代理 provider 继承**：子代理是否继承父代理的 provider 绑定，还是可以独立配置

## 验收标准

1. ProviderRegistry 支持注册、获取、列出多个 provider
2. Engine 的 5 个子组件可分别绑定不同 provider（通过配置或 API）
3. 单 provider 配置场景向后兼容，无需修改即可启动
4. 前端工作台展示多 provider 列表和组件绑定关系
5. 前端支持运行时修改组件的 provider 绑定
6. API 端点：`GET /agent/providers`、`GET /agent/provider-bindings`、`PUT /agent/provider-bindings`
7. 编译通过、现有测试不退化
