# 01 需求分析

## 文档信息

- Task ID: `202603100322-observability-worker-pool-metrics`
- 需求标题: 将 worker 池指标接入 observability 页面
- 日期: 2026-03-10
- 负责人: Codex

## 1. 需求背景

前一项改动已经把 worker 扩容逻辑收敛成“单服务 + 自动扩缩 worker 池”，并暴露了：

- `codescalpel_worker_pool_size`
- `codescalpel_worker_pool_busy`
- `codescalpel_worker_pool_target`
- `codescalpel_worker_job_queue_depth`

当前 `/observability` 页面还没有直接展示这些指标，用户希望把这部分接进去，形成可直接观察各语言 worker 池状态的统一页面。

## 2. 目标与非目标

### 2.1 目标

- 在 observability 后端响应中补充 worker 池观测数据
- 在 observability 页面中展示各语言 worker 池状态
- 覆盖至少：
  - 当前池大小
  - 当前忙碌数
  - 当前目标值
  - 当前队列深度

### 2.2 非目标

- 不新增独立页面
- 不改 Prometheus 抓取配置
- 不引入历史趋势图
- 不改 worker autoscaler 算法

## 3. 输入与输出

### 3.1 输入

- Prometheus 中已有 worker 池 metrics
- 当前 `/observability/overview` 聚合接口

### 3.2 输出

- `/observability/overview` 返回 worker 池结构化数据
- `/observability` 页面新增 worker 池可视化区域

## 4. 影响范围

- observability 后端 DTO
- observability 聚合 service
- Web 前端 API 类型
- observability 页面 UI
- i18n 文案

## 5. 约束条件

- 必须优先最小必要改动
- 不破坏现有 observability 页面结构
- 页面在 Prometheus 指标暂不可用时仍需可渲染

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 指标缺失或查询失败 | 页面局部空白 | 中 | 为每个语言返回 `available=false` |
| 前后端类型不同步 | 页面报错 | 中 | 同步更新 DTO 与 TS 类型 |
| 页面信息过密 | 可读性下降 | 中 | 使用按语言卡片分组展示 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 后端返回 worker 池数据 | `/observability/overview` 包含新字段 |
| AC-2 | 前端展示各语言 worker 池 | 页面可见 Go / Java / Rust 卡片 |
| AC-3 | 指标不可用时可降级 | 页面显示 unavailable，而非报错 |
| AC-4 | 真实指标可见 | 至少能看到当前 Go worker 池 size / busy / target / queue depth |

## 8. 结论

- 进入现状分析与方案设计
- 本次任务无阻塞
