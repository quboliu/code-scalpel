# 05 交付总结与闭环

- **task-id**：202607052237-enable-incremental-analysis
- **状态**：已闭环（D2 / P0-1 增量分析第一切片：启用 + 修复启用揭出的 2 个预存 bug + 真实两轮验证）

## 变更说明

1. **启用增量分析**（`68e20e2`）：`CS_INCREMENTAL_ENABLED` config 默认 false→true + compose 8 worker 显式 true；config 测试契约更新（DefaultTrue + EnvFalse 退回）。
2. **修复启用揭出的 2 个预存 bug**（`06752f9`，组长诊断+设计+review，codex 实施）：
   - **Bug A**：`updateLatestSuccessfulRunCAS` 引用 `projects.latest_successful_run_id` / `latest_successful_completed_at` 但列不存在 → Project 模型补两字段 + 迁移 0129/0130（拆单语句避免生产连接非 SimpleProtocol 下多语句 Exec 风险；因 0100 已在 ledger，加列走新编号迁移）。CAS SQL 逻辑不改。
   - **Bug B**：job 重试无条件 Create(run) 撞 uq_analysis_runs_job_id → 项目锁内、Create 前删该 job_id 旧 run 使幂等。

## 达成

- GOAL.md「语义级增量」质量基线壁垒**真正上线**：源不变的重分析从 21s（full）降到 2.14s（skip，10× 快）且不重写图；
- 顺带验证 A1 迁移系统的「加新迁移」端到端工作流（0129/0130 经 ledger runner 应用）。

## 范围与诚实边界

- **已做**：启用 + 修 2 bug + Skip/Full 真实验证；
- **未做（分期）**：PARTIAL 子图增量（v1.2，重活）——现仍是「零变化 Skip / 任意变化 Full」两档，改一行代码仍全量重跑；这是 review 既定的分期，非遗漏。

## 风险与回滚

- 回滚：`CS_INCREMENTAL_ENABLED=false` 一键回全量重建；迁移 0129/0130 只加列（IF NOT EXISTS）无破坏性，无需回滚。
- 全程止血→修复→验证→恢复，无数据损坏（analysis_runs 无 FK，删旧 run 安全；轮1 图正确写入、轮2 图稳定）。

## 遗留交接

- PARTIAL 子图增量（v1.2）；
- API 层「整包哈希去重」（source_unchanged 守卫，需 force 绕过）与 worker「文件级 fingerprint Skip」是两层去重，语义正交，本任务未合并。
