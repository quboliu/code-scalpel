# 05 修改说明

## 文档信息

- Task ID: `202603100322-worker-pool-autoscaling-refactor`
- 需求标题: Worker 池自动扩缩容重构
- 日期: 2026-03-10

## 1. 改了什么

- 移除了旧的“固定 worker + 手动扩容 pool”双轨结构
- 为每个语言 worker 改成单服务、进程内自动扩缩 worker 池
- 新增 worker 池上下限与轮询间隔配置
- 新增队列 pending 深度查询
- 新增 worker 池相关 metrics
- 删除历史手动扩容脚本 `scripts/ops/scale-workers.sh`
- 移除旧 `WORKER_METRICS_ENABLED` 分叉逻辑，worker metrics 端点固定保留

## 2. 为什么这么改

- 旧设计有两套扩容路径，维护成本高
- 手动扩容脚本不满足“自动扩容 / 自动缩容”的要求
- 统一到进程内 worker 池后，逻辑更集中，部署更简单
- 通过最小值 / 最大值约束，可以兼顾吞吐、资源上限和高可用

## 3. 改动文件清单

- [cmd/worker/main.go](/home/quboliu/WorkSpace/code-scalpel/cmd/worker/main.go)
- [internal/config/config.go](/home/quboliu/WorkSpace/code-scalpel/internal/config/config.go)
- [pkg/queue/postgres_queue.go](/home/quboliu/WorkSpace/code-scalpel/pkg/queue/postgres_queue.go)
- [pkg/metrics/metrics.go](/home/quboliu/WorkSpace/code-scalpel/pkg/metrics/metrics.go)
- [pkg/worker/worker.go](/home/quboliu/WorkSpace/code-scalpel/pkg/worker/worker.go)
- [deployments/docker-compose.yml](/home/quboliu/WorkSpace/code-scalpel/deployments/docker-compose.yml)
- [docs/change/202603100322-worker-pool-autoscaling-refactor/02-current-state.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-worker-pool-autoscaling-refactor/02-current-state.md)
- 删除：`scripts/ops/scale-workers.sh`

## 4. 配置 / 接口 / 数据变更

### 4.1 配置变更

- 新增：
  - `WORKER_POOL_MIN_WORKERS`
  - `WORKER_POOL_MAX_WORKERS`
  - `WORKER_POOL_SCALE_INTERVAL`
- 取消：
  - `WORKER_METRICS_ENABLED`

### 4.2 接口变更

- 无业务 API 变更
- worker 观测端点保持不变：
  - `/metrics`
  - `/health`
  - `/ready`

### 4.3 数据变更

- 无数据库 schema 变更

## 5. 风险与回滚

- 风险：
  - min/max 配置不合理会导致吞吐不足或资源浪费
  - autoscaler 基于队列 pending + busy，若未来要做更精细优先级调度，需要再演进
- 回滚方式：
  1. 回退 [pkg/worker/worker.go](/home/quboliu/WorkSpace/code-scalpel/pkg/worker/worker.go) 的 worker 池逻辑
  2. 回退 [pkg/queue/postgres_queue.go](/home/quboliu/WorkSpace/code-scalpel/pkg/queue/postgres_queue.go) 的 pending 查询
  3. 回退 [pkg/metrics/metrics.go](/home/quboliu/WorkSpace/code-scalpel/pkg/metrics/metrics.go) 的 worker 池指标
  4. 恢复 [deployments/docker-compose.yml](/home/quboliu/WorkSpace/code-scalpel/deployments/docker-compose.yml) 中旧编排

## 6. 已知限制

- 当前自动扩缩容是“进程内 goroutine 级”，不是容器级或节点级
- 扩缩依据仍然比较简单，尚未引入 CPU / 内存 / job 类型权重
- 高可用能力主要体现在“常驻下限 + 平滑缩容”，还不是跨主机冗余
