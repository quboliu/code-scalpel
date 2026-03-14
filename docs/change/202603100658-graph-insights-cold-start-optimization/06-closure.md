# 06 闭环交付

## 文档信息

- Task ID: `202603100658-graph-insights-cold-start-optimization`
- 需求标题: 图谱洞察冷请求多级性能优化
- 日期: 2026-03-10
- 负责人: Codex

## 1. 需求完成情况

- 已完成

本次已经完成的优化层次:

- 查询层:
  - 共享函数统计，减少重复重查询
- 服务层:
  - 版本化持久化 snapshot
  - 进程内缓存继续保留
- 生命周期层:
  - server 后台预热最近成功项目

## 2. 验收项对照

| 验收项 | 结果 |
| --- | --- |
| 冷请求明显改善 | 已满足 |
| 业务语义保持 | 已满足 |
| 多级优化 | 已满足 |
| 实际验证 | 已满足 |

## 3. 验证证据

- 首次冷请求:
  - `5.600s`
- 重启后首次请求:
  - `0.009s`
- snapshot 已落库:
  - `graph_insight_snapshots`
- 后台预热已生效:
  - 启动后可见 recent project snapshot 构建

## 4. 遗留问题

- 真正的首次冷构建仍有优化空间
- 当前主要残余成本已不在循环依赖，而在其他项目级聚合查询

## 5. 发布建议

- 可发布
- 当前改动对外协议兼容，风险主要集中在新增 snapshot 表和后台预热
- 观察点建议:
  - `codescalpel_graph_insights_build_duration_seconds`
  - `codescalpel_graph_insights_snapshot_requests_total`
  - `graph_insight_snapshots` 表增长情况

## 6. 后续待办

- 继续把 package/library/file 聚合改成更轻的派生查询
- 评估是否把 graph insights 彻底下沉到分析任务后离线生成
