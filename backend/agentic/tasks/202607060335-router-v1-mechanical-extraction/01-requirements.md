# 01 需求分析

## 文档信息

- Task ID: 202607060335-router-v1-mechanical-extraction
- 需求标题: `registerV1Routes` 机械抽取重构
- 日期: 2026-07-06
- 负责人: Codex
- 关联需求/工单: 用户 stdin spec

## 1. 需求背景

### 1.1 业务背景

`pkg/api/router.go` 是 API v1 路由和服务装配的组合根。当前 `registerV1Routes` 同时承担基础设施、中间件、服务、回写、handler 和路由注册，函数过长，后续维护风险高。

### 1.2 触发原因

用户要求对 `registerV1Routes` 做纯机械抽取，把上帝函数拆成分阶段结构，不改变任何运行时行为。

### 1.3 当前痛点

- 单函数内混合多类职责，审查构造顺序和依赖关系成本高。
- 双向回线、handler 构造和路由注册与服务构造交织，不利于后续局部改动。

## 2. 目标与非目标

### 2.1 目标

- 引入 `apiInfra`、`apiServices` 和分阶段构造/注册方法。
- 保持原构造调用、依赖顺序、条件判断、`.WithX()` / `.SetX()` 链和路由注册参数不变。
- 保留 `r.graphSvc`、`r.diagramRunner`、`r.thumbnailRunner`、`r.generationProcessor` 字段赋值。
- 将双向回线集中到 `wireBackReferences`。
- 保持 `registerAgentRuntime` 和 `registerRenderProxyRoutes` 调用不变并位于最后阶段。

### 2.2 非目标

- 不改任何 HTTP method、path、handler 或中间件语义。
- 不调整 auth、rate limit、AI provider、RAG、thumbnail、agent runtime 等业务逻辑。
- 不改数据库 schema、配置、部署脚本、`go.mod`。
- 不运行 docker、部署、e2e 或集成测试。

## 3. 用户故事（User Stories）

1. 作为后端维护者，我希望 `registerV1Routes` 拆成可命名阶段，以便审查服务装配时能快速定位职责。
2. 作为路由维护者，我希望路由注册仍保持原 method/path/handler/中间件集合，以便前后端契约不受重构影响。
3. 作为运行时维护者，我希望后台任务消费的 `r.*` 字段赋值保持不变，以便 API server 启动后台任务行为不变化。
4. 作为审查者，我希望双向回线集中到独立方法，以便明确区分前向依赖和反向注入。

## 4. 输入与输出

### 4.1 输入

- 用户输入: stdin spec 中的目标结构、绝对铁律和自检命令。
- 系统输入: 当前 `pkg/api/router.go` 实现。
- 依赖输入: 现有 Go 包类型与构造函数。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: 无变化。
- 日志/指标输出: 无变化。
- 代码输出: `registerV1Routes` 分阶段结构和私有辅助类型/方法。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api/router.go`

### 5.2 涉及接口

- `/api/v1` 下所有既有路由集合必须保持不变。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 无数据结构或存储变更。

### 5.5 涉及部署/运维

- 无部署和运维变更。

## 6. 约束条件

- 技术约束: 纯机械抽取，不能改变行为；依赖构造顺序必须保持消费者之前构造。
- 时间约束: 当前任务内完成。
- 兼容性约束: 路由、handler、中间件和服务装配语义保持兼容。
- 安全/权限约束: auth 和 optional auth 中间件逻辑不变。
- 仓库流程约束: 代码变更需产出任务文档和命令记录；代码文件改动限定在 `pkg/api/router.go`。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 抽取时误改服务构造顺序 | 运行时依赖缺失或行为改变 | 中 | 按原函数从上到下连续切段构造 |
| 丢失 `.WithX()` / `.SetX()` 链 | 功能退化 | 中 | 保留原链和条件判断原文 |
| 路由注册参数被改动 | API 行为改变 | 中 | registrar 中只搬移原 RegisterRoutes 调用 |
| 后台任务字段赋值丢失 | background task 不启动 | 中 | 在服务构造点保留 `r.*` 赋值 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 分阶段结构落地 | `registerV1Routes` 调用 infra、services、wire、registrar、agent runtime、render proxy 阶段 | 1 |
| AC-2 | 行为零变化 | 构造调用、条件判断、链式装配和路由注册参数保持原样搬移 | 2 |
| AC-3 | 后台任务字段保留 | 四个 `r.*` 字段仍在构造阶段赋值 | 3 |
| AC-4 | 双向回线独立 | 三个回写/发布器注入位于 `wireBackReferences`，`WithDocPromoter` 保持在 space 构造处 | 4 |
| AC-5 | 自检通过 | `go build ./...` 与 `go vet ./pkg/api/...` 均通过 | 1 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
