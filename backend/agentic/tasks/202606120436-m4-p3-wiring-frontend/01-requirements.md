# 01 需求分析

## 文档信息

- Task ID: 202606120436-m4-p3-wiring-frontend
- 需求标题: Code Scalpel M4 P3 接线与前端收官
- 日期: 2026-06-12
- 负责人: Codex
- 关联需求/工单: ADR 0022 记忆一等化与沉淀机制

## 1. 需求背景

### 1.1 业务背景

- M4 P1 已交付 PG 记忆与双 scope store，P2 已交付事件、脚本资产与 Hook。
- P3 需要把产物流水线结论、Routine 预制 handler 与前端管理界面接入到已交付底座。

### 1.2 触发原因

- 用户要求本趟完成 P3 收官交付，并明确禁止 git/docker，要求全量构建测试与报告。

### 1.3 当前痛点

- 产物四轨成功后的结论尚未自动进入项目记忆。
- Routine 仅有 automation_digest，缺术语册刷新与 24h 健康摘要。
- `/tack/memory` 仍适配旧 memory 字段，缺 confirmed 升格；Hook 缺最小前端管理入口。

## 2. 目标与非目标

### 2.1 目标

- artifact 四轨成功终态自动写项目 scope 记忆，source=auto，kind=conclusion，且同一分析版本幂等。
- 扩充 `lexicon_refresh` 与 `health_digest` 两个预制 handler，并注册为系统预制 Routine seed，默认 disabled。
- `/tack/memory` 支持 scope/kind/source 过滤、升格 confirmed、删除。
- `/tack` 增加 Hook 管理最小 UI，支持列表与启停。
- 补单测：结论写记忆幂等、两个 handler mock 逻辑、memory API。
- 执行并记录 Go 全量构建/测试、前端 tsc 与 next build。

### 2.2 非目标

- 不重新设计 M4 P1/P2 数据模型。
- 不引入新的 LLM 调用，不改变 Hook 执行安全模型。
- 不运行 git 或 docker。

## 3. 用户故事（User Stories）

> 强制：尽量**穷举**，每条用 `作为 <角色>，我希望 <功能>，以便 <收益>` 的格式，覆盖功能各侧面。
> 用户故事把需求锚回"谁、要什么、为了什么价值"，避免做着做着偏离用户。
> （借鉴 Matt Pocock `to-prd`；与第 8 节验收标准互链——每条故事应有对应验收项。）

1. 作为项目用户，我希望分析产物四轨完成后自动沉淀结论记忆，以便后续会话能复用项目结论。
2. 作为平台维护者，我希望预制术语册刷新例程，以便定期或手动重派 lexicon 轨。
3. 作为平台维护者，我希望每天看到 artifact/routine/hook 的 24h 健康摘要，以便晨间审阅自动化状态。
4. 作为用户，我希望在 `/tack/memory` 管理 PG 记忆，以便筛选、确认和删除记忆。
5. 作为用户，我希望在 `/tack` 管理 Hook 启停，以便控制事件自动化入口。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 页面过滤条件、升格/删除/启停动作、Routine handler 参数。
- 系统输入: `artifact_runs.artifact_meta`、`routine_runs`、Hook 执行 jobs、项目 owner。
- 依赖输入: P1 `pkg/memory`、P2 `pkg/events/scripts/hooks`、现有 REST 与前端 API 封装。

### 4.2 输出

- 页面/接口输出: Memory 列表、promote/delete 结果、Hook 列表与 enabled 更新结果。
- 数据输出: 项目结论记忆、RoutineRun output_summary、预制 Routine seed 行。
- 日志/指标输出: 测试与构建结果、报告 `/tmp/m4-p3-report.md`。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/artifact`
- `pkg/memory`
- `pkg/routine/handlers`
- `pkg/api/agent`
- `pkg/api/router`
- `pkg/hooks`
- `web/app/src/lib/api.ts`
- `web/app/src/app/(dashboard)/tack/*`

### 5.2 涉及接口

- `GET /api/v1/agent/memory`
- `POST /api/v1/agent/memory/:memory_id/promote`
- `DELETE /api/v1/agent/memory/:memory_id`
- `GET/PATCH /api/v1/hooks`
- `GET /api/v1/routines/handlers`

### 5.3 涉及配置

- 无新增环境变量。

### 5.4 涉及数据/存储

- `memories` 追加结论记忆；`routines` 追加系统预制 seed；读取 `artifact_runs/routine_runs/jobs/hooks`。

### 5.5 涉及部署/运维

- 不涉及部署脚本；需本地构建测试。

## 6. 约束条件

- 技术约束: 禁止再调 LLM 生成结论；GOCACHE 使用 `/tmp`；不得 `t.Skip`。
- 时间约束: 当前趟内完成最小闭环。
- 兼容性约束: 保持既有 project-scoped memory API 可用。
- 安全/权限约束: owner-scoped 访问；预制 Routine owner 为平台账户；默认 disabled。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 结论记忆重复写 | 污染记忆 | 中 | 使用 artifact conclusion meta key 查重 |
| 健康摘要统计口径不一致 | 晨间审阅误判 | 中 | 只统计近 24h 终态/执行计数并在摘要中标明窗口 |
| 前端字段旧契约 | 页面运行时报错 | 中 | 更新 TypeScript 类型并跑 tsc/build |
| 系统预制 seed 误启用 | 非预期后台执行 | 低 | seed 默认 paused/disabled |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 四轨成功写结论记忆 | source=auto、kind=conclusion、project scope，重复处理不重复写 | 1 |
| AC-2 | lexicon_refresh handler | 可按指定项目或全部已分析项目重派 lexicon 轨 | 2 |
| AC-3 | health_digest handler | 近 24h artifact/routine/hook 成败计数进入 RoutineRun output_summary | 3 |
| AC-4 | Memory API/UI | 列表过滤、confirmed 升格、删除可用 | 4 |
| AC-5 | Hook UI | 列表与启停可用 | 5 |
| AC-6 | 验证 | `go build ./...`、`go test ./...`、前端 tsc、next build 成功 | 1-5 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无；按用户授权直接实施。
- 是否存在阻塞: 暂无。
