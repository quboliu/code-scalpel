# 需求分析

## 文档信息

- Task ID: 202604011200-agent-architecture-refactor
- 任务级别: A 级（重构，多文件改动）
- 日期: 2026-04-01

## 需求背景

当前 `pkg/agent/` 包实现了一个 ReAct 模式的分析引擎，用于驱动 LLM 完成多步代码分析任务。通过对 Claude Code（Anthropic 官方 CLI 工具）的架构分析，发现其 agent 系统在以下方面具有显著优势：

1. **工具系统**：自描述、可组合、支持权限/并发/渲染元数据
2. **Agent 循环**：利用 LLM API 原生 tool_use 能力，无需额外 Planner
3. **子 Agent 体系**：支持 fork、in-process、remote 三种隔离级别
4. **上下文管理**：多策略压缩（auto-compact、snip、collapse）
5. **可扩展性**：Hook 系统、MCP 协议集成、Feature Flag

当前架构虽然功能完整，但存在若干设计层面的瓶颈，需要重构以提升可扩展性和维护性。

## 目标

1. 将工具系统从硬编码 switch 语句重构为注册制 + 接口驱动
2. 利用 LLM API 的原生 tool_use（function calling）能力替代自定义 Planner
3. 引入子 Agent 机制，支持任务分解和并行执行
4. 增强上下文管理，支持多策略压缩
5. 建立 Hook/中间件系统，提升可扩展性
6. 前端可观测所有变更（事件流、状态、工具调用详情）

## 非目标

1. 不迁移编程语言（保持 Go）
2. 不引入 React/Ink 终端 UI（我们是 Web 应用）
3. 不照搬 Claude Code 的遥测/analytics 系统
4. 不引入 Claude Code 特有的 buddy/sticker 等非核心功能
5. 不改变现有 Neo4j 知识图谱和分析工具的业务逻辑

## 输入输出

- 输入：当前 `pkg/agent/` 架构 + Claude Code 架构分析文档
- 输出：重构后的 agent 包，前端兼容的 API 接口

## 影响范围

- `pkg/agent/` — 核心重构目标
- `pkg/api/agent/` — API handler 适配
- `pkg/api/router.go` — LLM adapter 重构
- `internal/models/` — 数据模型可能调整
- `internal/config/` — 新增配置项
- `web/` — 前端需要适配新的事件流和工具元数据

## 约束条件

1. 保持向后兼容：现有 API 端点不能直接删除，可标记 deprecated
2. 现有 24 个分析工具的业务逻辑不变
3. Card Deck 机制保留并增强
4. SSE 事件流协议保持兼容或提供迁移路径
5. 数据库 migration 必须可回滚

## 风险点

1. LLM 原生 tool_use 需要 provider 支持（Claude 支持，DeepSeek 需验证）
2. 重构期间可能影响现有分析任务的稳定性
3. 子 Agent 引入后资源消耗可能增加
4. 前端需要同步适配

## 验收标准

1. 所有现有 24 个工具通过注册制加载，无 switch 硬编码
2. 支持 LLM 原生 tool_use 调用模式（保留 Planner 作为 fallback）
3. 支持至少一种子 Agent 模式（in-process）
4. 上下文压缩支持至少两种策略
5. 新增工具只需实现接口 + 注册，无需修改 engine
6. 现有 API 测试全部通过
7. 前端能展示工具元数据和 Agent 层级关系
