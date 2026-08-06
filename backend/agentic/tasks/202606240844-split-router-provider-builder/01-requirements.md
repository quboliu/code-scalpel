# 01 需求分析

## 文档信息

- Task ID: 202606240844-split-router-provider-builder
- 需求标题: 拆分 Router 中的 LLM provider 构建责任
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: `docs/architecture/refactor-scope-2026-06-24.md` R4

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 正在开发期做目录与代码之外的结构治理，当前后端组合根承担了过多跨域装配逻辑，影响后续代码重构的可读性和可验证性。

### 1.2 触发原因

前序 R1/R2/R3 已清理前端旧兼容路由、旧 graph engine 逃生口和旧 smoke 脚本。下一步需要处理后端 `pkg/api/router.go` 的超大组合根。

### 1.3 当前痛点

- `pkg/api/router.go` 超过 1000 行，同时包含 HTTP route、LLM provider 注册、agent LLM adapter、文件树 adapter、工具注册、render proxy 等职责。
- LLM provider 注册逻辑内嵌在 `registerV1Routes`，不利于单独测试 provider 顺序、默认 provider 与组件绑定。
- `agentLLMAdapter` 是 generation provider 与 agent runtime 的桥接层，长期放在 router 文件内会误导维护者把它当作 HTTP 层实现。

## 2. 目标与非目标

### 2.1 目标

- 把 LLM provider registry 构建逻辑从 `router.go` 中抽出，形成可单独测试的 builder。
- 把 `agentLLMAdapter` 与相关转换逻辑从 `router.go` 中抽出，保持 package 内部使用。
- 保持所有现有 HTTP 路由、配置键、provider 顺序、默认 provider、组件绑定与工具注入行为不变。
- 给 provider builder 增加聚焦单元测试，覆盖空配置、可用 provider 注册和组件绑定。

### 2.2 非目标

- 不重写 agent engine、tool registry、Routine 或 render proxy。
- 不改变任何外部 API、数据库结构、环境变量或部署脚本。
- 不修 Dependabot 安全告警，不升级依赖。

## 3. 用户故事（User Stories）

1. 作为维护者，我希望 `router.go` 只承担路由与服务装配，以便后续读代码时可以快速定位 HTTP 层责任。
2. 作为重构执行者，我希望 LLM provider 注册有独立测试，以便后续继续拆 agent runtime 时不靠人工猜测保护行为。
3. 作为项目负责人，我希望本次切片不改变运行时行为，以便开发期可以持续快速推进结构治理。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续执行下一步目录与非业务代码结构治理。
- 系统输入: 当前 `pkg/api/router.go`、`internal/config.GenerationConfig`、`agent.ProviderRegistry`。
- 依赖输入: `docs/architecture/refactor-scope-2026-06-24.md`、ADR 0015/0016/0017。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: 无变化。
- 日志/指标输出: 保持现有 provider 注册失败日志语义。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api`
- `pkg/agent`
- `pkg/generation`

### 5.2 涉及接口

- 无外部接口变更。

### 5.3 涉及配置

- 读取现有 `GenerationConfig`，不新增或删除配置。

### 5.4 涉及数据/存储

- 无数据库、对象存储或缓存结构变更。

### 5.5 涉及部署/运维

- 无部署脚本或运行环境变更。

## 6. 约束条件

- 技术约束: provider 注册必须继续要求 native `tool_use`；generation tools 仍需拿到首个可用 generation provider。
- 时间约束: 保持小切片，不展开更大规模 agent runtime 拆分。
- 兼容性约束: provider 名称、注册优先级、context window size 与组件绑定行为不得变化。
- 安全/权限约束: 不处理依赖安全告警，不触碰凭证读取方式。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 抽出 builder 时改变 provider 注册顺序 | 默认 provider 与 generation tools provider 可能变化 | 中 | 单元测试断言顺序相关结果 |
| 组件绑定迁移后吞错语义变化 | loop/synthesizer/evaluator/relay 绑定行为不一致 | 中 | 保持原先忽略 SetBinding 错误的语义，并测试已注册 provider 的绑定 |
| adapter 迁移导致接口断言丢失 | agent runtime 无法确认 tool_use / streaming 能力 | 低 | 保留编译期接口断言与 Go 测试 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | `router.go` 不再内嵌 provider 构建细节 | provider 构建迁入独立 builder，router 只调用 builder 结果 | US-1 |
| AC-2 | `agentLLMAdapter` 不再位于 router 文件 | adapter 与转换函数迁入独立文件，接口断言仍通过 | US-1 |
| AC-3 | provider 行为被测试覆盖 | 新增测试覆盖空配置、注册 provider、默认 provider 与组件绑定 | US-2 |
| AC-4 | 行为兼容 | Go 测试和 server build 通过，无外部接口变化 | US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
