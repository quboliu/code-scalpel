# 需求分析：Artifact 执行稳定性根因修复

## 背景

用户反馈项目 `85a6c753-f0a7-44b7-aad2-76c52602aca2` 的详情页长期显示 `Profile is generating`。排查确认该项目源码分析已成功，但四条 artifact 任务仍处于 pending；队列前方的 `duckdb` lexicon artifact 任务卡住，同时普通 worker 的 stale recovery 把对应 `jobs` 行重置为 pending，`artifact_runs` 仍保持 running，形成 split-brain。

## 目标

- 消除普通 language worker 误回收 artifact job 的边界错误。
- 为 artifact processor 补齐 timeout、heartbeat、并发处理、状态对账能力，避免单个 lexicon 卡死阻塞全站 profile。
- 修正 artifact track 依赖：profile 不应在 enrich / lexicon 之前盲目执行。
- 提供回归测试，覆盖 split-brain、head-of-line blocking、依赖顺序等核心风险。

## 非目标

- 本轮不引入 Temporal。
- 本轮不完成 `artifact_runs` lease 单所有权模型的数据库迁移；该迁移作为下一阶段根治重构设计保留。
- 本轮不改前端展示逻辑。

## 验收标准

- 普通 worker recovery 只处理自己拥有的 language/job type，不再碰 `artifact.*`。
- artifact processor 对单 job 执行有 timeout 和 heartbeat。
- artifact 队列可有界并发，单个卡住任务不会阻塞所有后续任务。
- stale/split-brain artifact 状态可被 reconciler 收敛。
- profile 在同一 project/version 的 enrich 与 lexicon 成功后才被 claim。
- 单测覆盖新增语义，并通过相关包测试。
