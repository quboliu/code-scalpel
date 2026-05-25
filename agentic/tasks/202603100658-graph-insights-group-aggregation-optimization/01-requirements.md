# 01 需求分析

## 文档信息

- Task ID: `202603100658-graph-insights-group-aggregation-optimization`
- 需求标题: 图谱洞察分组聚合查询二阶段优化
- 日期: 2026-03-10
- 负责人: Codex

## 1. 需求背景

- 上一阶段已经通过函数统计共享、持久化 snapshot、后台预热，把 `graph/insights` 冷请求从 16s - 18s 降到了约 5.6s。
- 当前剩余慢点主要集中在 package / library / file 三类分组洞察查询。

## 2. 目标与非目标

### 2.1 目标

- 继续压缩无 snapshot 时的首次构建耗时
- 重点优化 package / library / file 这三类分组洞察
- 保持现有图谱页协议和业务语义不变

### 2.2 非目标

- 不修改前端协议
- 不移除已有 snapshot 机制
- 不重做函数和 drilldown 逻辑

## 3. 输入与输出

### 3.1 输入

- 项目图谱中的 Entity、CALLS、REFERENCES、file、qualified_name 等信息

### 3.2 输出

- 更快构建出的:
  - 热点库
  - 热点包
  - 热点文件

## 4. 影响范围

- `pkg/graph/neo4j/client.go`
- `pkg/api/graph/service.go`

## 5. 约束条件

- 不能降低现有洞察可用性
- 必须基于当前真实图 schema
- 需要实际重建并对照验证

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 分组派生规则与现有结果偏差 | 榜单变化 | 中 | 保持同样的 package/library/file 推导规则 |
| 新查询一次聚合过大 | 仍然偏慢 | 中 | 将 entity count 与 edge count 拆成更可控的两个阶段 |
| 结果拼装错误 | 接口数据错位 | 低 | 做真实项目返回值核对 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 冷构建继续下降 | 大项目首次构建进一步低于上一阶段 |
| AC-2 | 三类榜单仍正常返回 | library/package/file 均有数据 |
| AC-3 | 结果结构不变 | 前端无需协议变更 |
| AC-4 | 实际验证 | 完成真实项目联调 |

## 8. 结论

- 是否进入现状分析: 是
- 是否存在阻塞: 无
