# 03 方案设计

## 文档信息

- Task ID: `202603100322-worker-horizontal-scaling`
- 需求标题: Worker 水平扩容能力建设
- 日期: 2026-03-10

## 1. 设计目标

- 在不破坏默认部署和观测入口的前提下，给 worker 增加实际可用的水平扩容能力

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 直接对现有 `worker` 服务 `--scale` | 最直接 | 会被 `container_name` 和端口映射卡死 | 否 |
| B | 去掉现有 worker 的端口和容器名，全部改成可扩服务 | 架构干净 | 会破坏现有观测入口和文档地址 | 否 |
| C | 保留现有单实例观测 worker，新增可扩容 pool 服务 | 改动最小，兼顾扩容与稳定观测 | pool 副本不具备固定外部观测地址 | 是 |

## 3. 最终方案

### 3.1 方案说明

- 保留现有三个单实例 worker 服务不变：
  - `worker`
  - `worker-java-runtime`
  - `worker-rust-runtime`
- 新增三个 pool 服务：
  - `worker-go-pool`
  - `worker-java-pool`
  - `worker-rust-pool`
- pool 服务特点：
  - 不设置 `container_name`
  - 不暴露宿主机端口
  - 通过 `profiles: [scale]` 按需启用
  - 默认关闭 metrics HTTP server，避免无意义端口占用
- 新增统一运维脚本：
  - `scripts/ops/scale-workers.sh <language> <replicas>`

### 3.2 选择理由

- 对现有部署侵入最小
- 不破坏现有可观测性页面依赖的固定 worker 地址
- 可以立刻用于高并发时临时扩容

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 配置 | `WorkerConfig` | 增加 metrics 开关 |
| 代码 | `cmd/worker/main.go` | 支持按配置关闭 metrics server |
| 编排 | `docker-compose.yml` | 新增 pool 服务 |
| 运维 | `scripts/ops/scale-workers.sh` | 统一扩容入口 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 无对外业务 API 变更

### 5.2 数据结构变更

- 无数据库结构变更

### 5.3 配置变更

- 新增 `WORKER_METRICS_ENABLED`，默认 `true`

## 6. 兼容性影响

- 默认 `docker compose up -d` 行为不变
- 原有 worker metrics 地址不变
- 扩容能力通过新 profile 和脚本启用

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| pool 服务不可观测 | 难以按副本排查问题 | 保留单实例 worker 作为稳定观测入口 | 队列 backlog、任务耗时 |
| 运维误扩到错误语言 | 资源浪费 | 脚本做语言校验 | 容器数量 |

## 8. 回滚方案

1. 删除 pool 服务定义
2. 删除 `WORKER_METRICS_ENABLED`
3. 删除扩容脚本
4. 重启默认服务

## 9. 验证方案

- 默认服务仍可正常运行
- 使用扩容脚本将 go pool 扩到 2 个副本
- `docker compose ps` 可看到目标副本数
- 原有 worker `/ready` 端点仍可访问

## 10. 设计结论

采用“单实例观测 worker + 按需启用的可扩容 pool”方案，先把水平扩容能力做出来，再在后续阶段补更细粒度的多副本观测。
