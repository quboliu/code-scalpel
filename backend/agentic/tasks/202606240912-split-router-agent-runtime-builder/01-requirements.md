# 01 需求分析

## 文档信息

- Task ID: 202606240912-split-router-agent-runtime-builder
- 需求标题: 拆分 Router 中的 Agent runtime 装配责任
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: `docs/architecture/refactor-scope-2026-06-24.md` R4/R5 后续

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 已完成前端旧入口清理、旧 smoke 脚本清理，以及 `router.go` 中 provider builder / LLM adapter 的第一轮拆分。后续需要继续降低 API composition root 的复杂度，为 Agent runtime、Graph read-model 与命名迁移创造更清楚的 seam。

### 1.2 触发原因

`pkg/api/router.go` 仍在 `registerV1Routes` 中直接装配统一 Agent Harness：ToolRegistry、Agent Engine、Conversation memory、contextmanager compaction、Draw/Cody/Doc/QA surface 注入，以及 Routine scheduler。

### 1.3 当前痛点

- `registerV1Routes` 仍需要理解 Unified Agent Harness 的内部装配顺序，HTTP router 的 interface 接近 implementation。
- Agent runtime 装配无法单独定位和审查，新增 surface/tool 时仍要编辑 router 主流程。
- Routine、QA、Cody、Draw、Doc Workbench 的注入细节混在路由注册里，Locality 不够。

## 2. 目标与非目标

### 2.1 目标

- 把统一 Agent Harness 的 runtime / tool registry / surface wiring 装配从 `router.go` 主流程中抽出。
- 保持 `registerV1Routes` 只保留调用 builder 的少量代码。
- 保持所有路由、provider registry、tool 注册顺序、Routine scheduler、Draw/Cody/Doc/QA 注入行为不变。
- 不扩大到 render proxy、所有 service/handler factory 或 Graph read-model seam。

### 2.2 非目标

- 不改变 `pkg/agent` runtime interface。
- 不新增或删除 tool。
- 不改变 Routine 调度与安全模型。
- 不修改数据库、配置、鉴权、部署脚本或前端。
- 不处理 Dependabot 安全告警。

## 3. 用户故事（User Stories）

1. 作为维护者，我希望 router 不承载 Agent Harness 细节，以便查看 HTTP 路由时不被 runtime 装配淹没。
2. 作为后续重构执行者，我希望 Agent runtime 装配集中在一个 builder Module，以便继续拆 tool registry / routine / QA 时有更好的 Locality。
3. 作为项目负责人，我希望本轮只做结构迁移不改行为，以便开发期快速推进且保持风险可控。

## 4. 输入与输出

### 4.1 输入

- 用户输入: “继续推进”。
- 系统输入: 当前 `pkg/api/router.go`、R4 provider builder、ADR 0015/0016/0017。
- 依赖输入: `docs/architecture/refactor-scope-2026-06-24.md`。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: 无变化。
- 日志/指标输出: 无变化。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api`
- `pkg/agent`
- `pkg/routine`
- `pkg/api/drawchat`
- `pkg/api/doccreation`
- `pkg/api/graph`

### 5.2 涉及接口

- 无外部 HTTP/API 接口变更。

### 5.3 涉及配置

- 读取现有配置，不新增、不删除配置。

### 5.4 涉及数据/存储

- 无 schema 或数据迁移。

### 5.5 涉及部署/运维

- 无部署脚本变更。

## 6. 约束条件

- 技术约束: provider builder 的输出必须原样进入 agent engine；tool registry 注册顺序不得变。
- 时间约束: 保持小切片，不同时拆 render proxy 或 Graph read-model。
- 兼容性约束: Draw/Cody/Doc/QA/Routine 路由和注入语义必须保持。
- 安全/权限约束: Routine 只能继续使用现有安全默认和只读工具 allowlist。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 迁移时改变 tool 注册顺序或漏注册 | Agent 能力缺失或 skill allowed_tools 行为变化 | 中 | 只移动代码，不改注册调用；用 Go 测试和 build 覆盖 |
| 漏掉 surface 注入 | Draw/Cody/Doc/QA 某入口失去 runtime | 中 | builder deps 显式列出 surface 服务 |
| Routine scheduler 未回写 Router 字段 | 后台调度不启动 | 中 | builder 仍设置 `r.routineService` / `r.routineScheduler` |
| Graph QA unified runner 未注入 | QA 回退或失效 | 中 | 保留 `SetUnifiedQARunner` 调用并测试编译 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Router 主流程变薄 | `registerV1Routes` 不再内嵌 Agent Harness 长装配块 | US-1 |
| AC-2 | Agent runtime 装配集中 | 新 builder 承载 provider registry、tool registry、surface wiring、Routine、QA 注入 | US-2 |
| AC-3 | 行为兼容 | Go 测试与 server build 通过，无接口/配置/数据变更 | US-3 |
| AC-4 | 任务闭环 | 任务文档、commands、commit、push 完成 | US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
