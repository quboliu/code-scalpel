# 03 方案设计

## 文档信息

- Task ID: `202603100322-worker-pool-autoscaling-refactor`
- 需求标题: Worker 池自动扩缩容重构
- 日期: 2026-03-10

## 1. 设计目标

- 以单一 worker 架构替代当前“固定 worker + pool”双轨结构

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保留双轨，增加自动拉起 pool | 复用现状 | 复杂度高，仍有两套逻辑 | 否 |
| B | 每个语言只保留一个容器，容器内自动扩缩 goroutine worker 池 | 逻辑统一，改动可控 | 扩缩容粒度是进程内，不是容器级 | 是 |
| C | 引入独立 autoscaler 服务操作 Docker | 容器级扩缩容 | 复杂，侵入部署 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 每个语言只保留一个 worker 服务
- worker 进程内部维护一个 worker 池
- 关键配置：
  - `WORKER_POOL_MIN_WORKERS`
  - `WORKER_POOL_MAX_WORKERS`
  - `WORKER_POOL_SCALE_INTERVAL`
- 自动扩缩逻辑：
  - 周期性读取该语言 `pending` 队列深度
  - 结合当前 busy worker 数，计算目标规模
  - `target = clamp(min, max, pending + busy)`
  - 若 target > current，则增 worker
  - 若 target < current，则让多余 worker 在完成当前 job 后退出
- 高可用策略：
  - `min >= 1`
  - 默认保留至少 1 个常驻 worker
  - 推荐可按语言设置不同 min/max

### 3.2 选择理由

- 真正只保留一套逻辑
- 运维面更简单
- 仍能在单语言任务积压时自动提高吞吐

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `queue` | 增加 pending 深度查询 |
| 代码 | `worker` | 引入自动扩缩 worker 池 |
| 配置 | worker pool 参数 | 增加 min/max/interval |
| 指标 | worker pool 指标 | 观察池规模和 busy 数 |
| 部署 | compose | 移除 pool 服务和手动扩容脚本 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 无业务 API 变更

### 5.2 数据结构变更

- 无数据库结构变更

### 5.3 配置变更

- 新增：
  - `WORKER_POOL_MIN_WORKERS`
  - `WORKER_POOL_MAX_WORKERS`
  - `WORKER_POOL_SCALE_INTERVAL`

## 6. 兼容性影响

- 默认 worker metrics / ready 地址保持不变
- 手动扩容脚本和 pool 服务会被移除
- 运维方式从“手动 scale 容器”变为“配置进程内自动扩缩容”

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 缩容打断执行 | 任务失败 | 仅在 job 完成后退出 worker | job 失败率 |
| min/max 配置不合理 | 吞吐不足或资源浪费 | 设置保守默认值 | queue depth, pool size |

## 8. 回滚方案

1. 回退 worker 池自动扩缩逻辑
2. 回退 queue 深度查询和 pool metrics
3. 恢复 compose 中 pool 服务与手动脚本
4. 重建并重启 worker

## 9. 验证方案

- 默认 worker 正常启动
- 构造多任务积压，池规模升高
- 积压消失后，池规模回落到下限
- compose 中不再存在 pool 服务

## 10. 设计结论

采用“单服务 + 进程内自动扩缩 worker 池”方案，彻底替代当前双轨扩容逻辑。
