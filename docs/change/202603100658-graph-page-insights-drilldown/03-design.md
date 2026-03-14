# 03 方案设计

## 文档信息

- Task ID: `202603100658-graph-page-insights-drilldown`
- 需求标题: 图谱洞察支持点击钻取并补充跨包调用/核心入口/循环依赖分析
- 日期: 2026-03-10
- 负责人: Codex

## 1. 设计目标

- 把图谱洞察从“静态榜单”升级为“可点击、可钻取”的分析面板

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 每类洞察单独做一个 drilldown 接口 | 语义直观 | 接口膨胀，维护差 | 否 |
| B | 统一做 `insights/drilldown`，按 kind 分发 | 结构统一，前端状态简单 | 后端分发逻辑稍多 | 是 |
| C | 完全在前端基于已有图数据推导 | 改动小 | 数据不全，不满足需求 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 扩展 `graph/insights` 返回：
  - `cross_package_calls`
  - `entry_functions`
  - `cyclic_packages`
- 新增接口：
  - `GET /api/v1/projects/:id/graph/insights/drilldown`
- `kind` 支持：
  - `library`
  - `package`
  - `file`
  - `function`
  - `cross_package`
  - `cycle`
- drilldown 返回统一结构：
  - 当前对象摘要
  - outgoing links
  - incoming links

### 3.2 关键定义

- 核心入口函数：
  - `outgoing_calls` 高
  - `incoming_calls` 相对低
  - 适合作为“往外发散”的入口
- 循环依赖包：
  - 包 A 调包 B，且包 B 调包 A
  - 本期先做“双向调用成环”的 package pair
- 跨包调用：
  - 来源包与目标包不同
  - 按调用次数排序

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | 扩展图谱洞察 DTO | 增加 3 类榜单与 drilldown 结构 |
| 代码 | Neo4j 增加 drilldown 查询 | 返回入度/出度视图 |
| 接口 | 新增 `/graph/insights/drilldown` | 点击洞察时调用 |
| 前端 | 图谱页增加 drilldown 面板 | 展示 incoming/outgoing |
| 前端 | 新增 3 组洞察榜单 | 可点击分析 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 扩展：
  - `GET /projects/:id/graph/insights`
- 新增：
  - `GET /projects/:id/graph/insights/drilldown?kind=...`

### 5.2 数据结构变更

- 新增：
  - `GraphCallPairItem`
  - `GraphCycleItem`
  - `GraphInsightDrilldownResponse`

### 5.3 配置变更

- 无

## 6. 兼容性影响

- 向后兼容:
  - 是
- 前端兼容:
  - 需同步发布当前仓库前后端
- 数据兼容:
  - 是

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| drilldown 查询复杂 | 接口时延上升 | 限制返回 top N 并做缓存 | 接口延迟 |
| 包循环查询结果过多 | 页面噪音 | 只保留 top 5 | 榜单可读性 |
| 核心入口定义争议 | 认知偏差 | 用清晰的启发式排序并在文案中保持中性 | 用户反馈 |

## 8. 回滚方案

1. 回退新增榜单字段
2. 回退 drilldown API
3. 回退图谱页点击和详情面板
4. 重建并重启 `server` 与 `frontend`

## 9. 验证方案

- Go 编译通过
- 前端构建通过
- 真实项目能返回 3 组新增榜单
- 点击某个热点项后 drilldown 返回 incoming/outgoing 列表

## 10. 设计结论

- 是否可实施: 是
- 实施边界:
  - 本期 drilldown 以 top list 为主，不做任意深度路径探索
