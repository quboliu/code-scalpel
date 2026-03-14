# 02 现状分析

## 文档信息

- Task ID: `202603100322-worker-pool-autoscaling-refactor`
- 需求标题: Worker 池自动扩缩容重构
- 日期: 2026-03-10

## 1. 当前实现位置

| 文件 | 作用 |
| --- | --- |
| [worker.go](/home/quboliu/WorkSpace/code-scalpel/pkg/worker/worker.go) | 当前单 worker 主循环 |
| [postgres_queue.go](/home/quboliu/WorkSpace/code-scalpel/pkg/queue/postgres_queue.go) | 队列消费 |
| [docker-compose.yml](/home/quboliu/WorkSpace/code-scalpel/deployments/docker-compose.yml) | 固定 worker + pool 双轨编排 |
| `scripts/ops/scale-workers.sh` | 历史上的手动扩容脚本 |

## 2. 当前调用链

```text
worker.Run
  -> 单 goroutine 循环
  -> processNextJob

docker-compose
  -> 固定 worker 服务
  -> 额外 pool 服务（按需启用）
```

## 3. 当前实现机制

- 固定 worker 负责默认运行和观测
- pool 服务负责手动补充吞吐
- 自动扩缩容不存在
- worker 进程内部仍是单 goroutine 串行消费

## 4. 已知问题

- 双轨结构复杂
- 手动扩容依赖脚本
- 自动缩容不存在
- worker 池上限 / 下限不在同一套逻辑内表达

## 5. 上下游影响

### 5.1 上游

- 运维部署流程
- 本地排查和重部署流程

### 5.2 下游

- PostgreSQL 队列消费速度
- 各语言分析吞吐
- worker metrics 观测视图

## 6. 现状结论

当前更合理的重构方向是：每个语言只保留一个 worker 服务，把扩缩容收敛到进程内 worker 池，由它根据队列积压自动调整 goroutine 数量。
