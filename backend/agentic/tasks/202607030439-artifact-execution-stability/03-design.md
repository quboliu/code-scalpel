# 方案设计：Artifact 执行稳定性修复

## 候选方案

### 方案 A：直接引入 Temporal

优点是 durable workflow 能统一处理 retry、timeout、heartbeat 和恢复。缺点是 artifact 当前形态主要是有依赖的后台扇出任务，不是跨天、多阶段、补偿式 workflow；引入 Temporal 会带来 determinism、workflow versioning、自托管运维、projection 对账等长期成本。

### 方案 B：继续只补现有 Postgres jobs

仅增加 heartbeat / timeout 能止血，但不处理 track 依赖和 split-brain 对账，仍偏局部补丁。

### 方案 C（采用）：先修现有执行正确性，再迁 artifact 单所有权模型

本轮在现有表结构下补齐必要正确性：所有权隔离、timeout、heartbeat、有界并发、依赖 gating、reconcile。下一阶段把 artifact 执行真相收归 `artifact_runs` lease 字段，停止为 artifact 创建 `jobs` 行，从结构上消除双所有权。

## 本轮实施切片

1. `queue.RecoverStaleJobs` 增加 ownership filter，普通 worker recovery 只处理该 worker 的 language 和允许的 job type。
2. artifact processor 增加配置：
   - worker 并发数；
   - heartbeat interval；
   - stale recovery interval；
   - per-track timeout。
3. artifact processor 启动有界 worker pool，使用现有 `FOR UPDATE SKIP LOCKED` claim。
4. claim 时执行依赖 gating：`profile` 只有在同 project/version 的 enrich 与 lexicon succeeded 后才可 claim。
5. job 执行时用 job-scoped context，并启动 heartbeat goroutine 更新 `jobs.locked_at`。
6. artifact 专用 recovery/reconciler：
   - processing job 超过 lock timeout 时，同步把 job/run 回 pending 或 failed；
   - run running 但 job 非 processing 时按 job 状态收敛。
7. 补单测覆盖关键行为。

## 构建链路修正

Joern worker 镜像包含约 2GB 的 `joern-cli.zip`。原 Dockerfile 已使用 BuildKit cache mount，但没有稳定 cache id，也不支持显式预置本地 zip，导致跨 builder / cache prune / 上下文变化后容易重新走 GitHub 下载。

本轮把 Joern CLI 处理成两层本地输入：

1. `deployments/docker-compose.yml` 为 Joern worker 增加 `joern-cache` additional context，默认路径为 `deployments/joern-cache`，可通过 `CS_JOERN_CACHE_DIR` 覆盖。
2. `deployments/docker/worker-joern/Dockerfile` 优先从 `/joern-local/joern-cli-${JOERN_VERSION}.zip` 复制本地预置包。
3. 没有本地预置包时再下载，并写入固定 BuildKit cache id `code-scalpel-joern-cli-v4.0.548`。
4. `scripts/prefetch-joern-cli.sh` 用于提前下载和校验 zip。
5. `.dockerignore` 排除 `deployments/joern-cache`，避免 2GB zip 混入主构建上下文。

## 后续根治重构

为 `artifact_runs` 增加 lease 字段：`lease_owner`、`lease_expires_at`、`heartbeat_at`、`attempt` 等。artifact worker 直接 lease `artifact_runs`，artifact 不再创建 `jobs` 行，`jobs` 只保留 code analysis / hook / layout 等其它任务。

## 回滚方案

- 代码回滚后仍可使用旧 `jobs` 驱动 artifact。
- 本轮不改数据库结构，回滚风险低。
- 若并发引发外部 LLM 压力，可通过配置把 artifact worker concurrency 调回 1。
