# 01 需求分析

- **task-id**：202607052237-enable-incremental-analysis
- **级别**：**P**（默认分析路径行为变更）
- **来源**：架构评审债务 **D2**、路线图 **P0-1**（增量分析——产品壁垒，GOAL.md 质量基线承诺）。

## 背景

`CS_INCREMENTAL_ENABLED` 默认 false → 默认路径**每次全量重建**。增量执行器（`pkg/worker/incremental_executor.go`）早已实现且测试齐全（项目锁+heartbeat、analysis_runs 状态机、fingerprint 决策、CAS 安全指纹保存），但一直默认关闭，GOAL.md 的「语义级增量」承诺形同虚设。

增量只有 Skip/Full 两档（PARTIAL 子图增量是 v1.2 分期）：内容全未变 → Skip（只 bump last_seen，不重跑不重写图）；任意变化/新增/删除 → Full（跑现有全量 pipeline，与旧行为等价）。

## 目标（P0-1 第一切片：启用 + 真实工作负载验证）

1. 把 `IncrementalEnabled` 默认从 false 翻为 **true**（产品方向）；compose worker 显式 `CS_INCREMENTAL_ENABLED=true`；
2. 真实工作负载验证 Skip/Full 两档（部署后对真实 codeset 两轮重分析）；
3. 保留退回开关（env=false 回旧行为）。

## 非目标

- 不实现 PARTIAL 子图增量（v1.2，重活，后续 codex）；
- 不改增量执行器逻辑（已就绪）。

## 影响范围

- `internal/config/config.go`（默认值）+ config 测试契约；`deployments/docker-compose.yml`（8 worker env）。无 schema、无 API 变更。

## 约束与风险（P 级）

- 行为变更：内容零变化重分析从「全量重跑」变「Skip」——用户体验提升，但若 fingerprint 逻辑有误可能错误短路（漏更新图）。缓解：执行器有「拒绝空指纹覆盖」CAS 守卫 + 完整测试；**真实两轮重分析验证** Skip 确实发生且图未损；首次分析必是 Full（无既有指纹）。
- 退回：`CS_INCREMENTAL_ENABLED=false` 一键回全量。

## 验收标准

1. config 默认 true，退回 env=false 生效（单测）；worker 包测试绿；
2. 部署后真实 codeset：第 1 轮分析 → `analysis_runs.update_decision='full'` + 存指纹；第 2 轮（源不变）→ `update_decision='skip'` + 明显更快 + 图节点/边计数不变；
3. 修改源（重传变化的 zip）→ 第 3 轮回 `full`（可选，时间允许）。

## 增补需求：增量路径预存 bug 止血

真实工作负载启用时揭出两个被默认关闭掩盖的预存 bug，均影响数据/分析正确性，按 P 级处理：

- **Bug A**：`updateLatestSuccessfulRunCAS` 引用 `projects.latest_successful_run_id` 与 `projects.latest_successful_completed_at`，但运行迁移链没有创建这两列，真实 Postgres 报 42703。
- **Bug B**：job 重试时 `analysis_runs.job_id` 唯一约束与无条件 `Create(run)` 冲突，上一次失败尝试留下的 run 会让重试撞 23505。

本增补只执行组长在 `03-design.md`「实施中重大发现」定版的修法：补 Project 模型字段和末尾迁移；在 `AnalyzeWithFingerprint` 已持项目锁后、`Create(run)` 前清理同 job 的旧 `analysis_runs`。不改 CAS SQL 语义，不改清理位置，不触碰 Docker、运行中服务、commit 或 push。
