# 03 方案设计

## 文档信息

- Task ID: `202606181055-ua-cards-edge-category-filters`
- 需求标题: Cards 边过滤器对齐 UA 边类别语义
- 日期: 2026-06-18
- 负责人: Codex

## 1. 设计目标

- 对齐 UA 的边类别概念和默认全开语义。
- 保留 Cards 对未知关系类型和聚合边的兼容。
- 将过滤判断沉到纯函数，便于测试和后续 Domain/Knowledge 视图复用。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 继续使用原始 relType，只改 UI 文案 | 改动最小 | 仍不符合 UA 语义，后续迁移困难 | 否 |
| B | 完全照搬 UA `FilterState`，把节点类型也改为 Set | 源码形态最像 UA | 会扩大改动范围，影响节点类型 chip 与现有组件 | 否 |
| C | 在现有状态模型内引入 UA edge category，保持节点过滤不变 | 收益集中，兼容现有代码，能补齐主要缺口 | 与 UA store 不是 100% 同构 | 是 |

## 3. 最终方案

### 3.1 方案说明

- 新增 Cards 侧 `CardsEdgeCategory` 与 `CARDS_EDGE_CATEGORY_MAP`，内容对齐 UA。
- `CardsFilterState.edgeTypes` 升级为 `edgeCategories`。
- 初始过滤状态默认启用全部 UA 边类别。
- FilterPanel 边类别区显示固定 UA 8 类。
- `isEdgeAllowedByFilters` 对每条边拆分 relType：
  - relType 命中已启用类别则保留。
  - 所有 relType 都命中已禁用类别则隐藏。
  - relType 没有任何已知类别映射时默认保留，避免误杀未知图谱数据。
  - 聚合边含多个 relType 时，任一启用类别命中即保留。

### 3.2 选择理由

- 能直接解决 UI 与行为不一致。
- 不碰后端 schema，不扩大到节点过滤重构。
- 为后续 DomainGraph/KnowledgeGraph 迁移保留统一类别语言。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 引入 Cards edge category 类型与过滤纯函数 | AFK | — | 1, 2, 3 | 单元测试 |
| S-2 | FilterPanel UI 切换到边类别 | AFK | S-1 | 1 | 组件/真实前端验证 |
| S-3 | 部署与冒烟 | AFK | S-1, S-2 | 1 | 3000 Puppeteer 冒烟 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Cards 过滤状态 | 边过滤从 raw relType 改为 edge category |
| 代码（模块/接口级） | Cards 可见图计算 | 增加 relType 到 category 的映射与判断 |
| 代码（模块/接口级） | FilterPanel | 显示类别 checkbox |
| 测试 | 过滤纯函数测试 | 覆盖 behavioral/structural/unknown/聚合边 |
| 部署 | 前端部署 | 重建 3000 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无后端接口变更。

### 6.2 数据结构变更

- 前端内部 `CardsFilterState` 将新增或替换为 `edgeCategories: Record<CardsEdgeCategory, boolean>`。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 不影响后端数据和 URL。
- 前端兼容: 只影响 Cards 视图内部过滤器状态。
- 数据兼容: 未知 relType 默认保留。
- 部署兼容: 仅需前端重建。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 用户原本依赖 raw relType 精细过滤 | 过滤粒度变粗 | 这是 UA 对标要求；后续可在高级模式补 raw filter | 真实前端操作 |
| 类别映射错误 | 边显示异常 | 使用 UA 原始映射并加测试 | 单测和冒烟 |
| structural 关闭后层级边消失 | 图结构看起来少边 | reset 可恢复，符合类别语义 | 冒烟截图 |

## 9. 回滚方案

### 9.1 回滚条件

- Cards 页面无法打开。
- FilterPanel 打开时报错。
- 类别过滤导致所有边异常消失且无法重置。

### 9.2 回滚步骤

1. 回滚本任务提交。
2. 重建并部署 frontend。
3. 在 3000 重新做 Cards 冒烟。

### 9.3 回滚影响

- 回到 raw relType 过滤。

## 10. 验证方案

### 10.1 构建验证

- `npm run build`

### 10.2 测试验证

- 新增并运行 Cards edge category filter 单元测试。
- `npx tsc --noEmit`

### 10.3 冒烟验证

- 3000 打开 Cards。
- 打开过滤器。
- 关闭 behavioral 类别后确认面板可操作、无 console error。

### 10.4 监控观察点

- 浏览器 console error。
- Cards 页面是否能正常加载、过滤器是否能打开和重置。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 Cards 前端过滤语义。
- 需补充事项: 无。
