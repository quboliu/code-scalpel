# 03 方案设计

## 文档信息

- Task ID: 202606191046-ua-cards-container-zoom-auto-expand
- 需求标题: Cards container 缩放自动展开
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 对齐 UA zoom auto-expand 语义。
- 只扩展现有 container expanded state，不引入全局 store。
- 几何判断可测试，组件层只负责调度状态。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | zoom > 1.0 展开全部 container | 实现简单 | 大图会突然膨胀，违背视口语义 | 否 |
| B | CardsGraphCanvas 传 canvas bounds，GraphView 只展开视口内 container | 符合 UA，范围可控 | 需要新增 viewport helper | 是 |
| C | 直接使用 DOM class 查询可见 node | 快速 | 难测、依赖 React Flow DOM | 否 |

## 3. 最终方案

- `CardsGraphCanvas` 为 flow wrap 增加 ref，并在 `onMove` 时把 `{ width, height }` 传给 `CardsGraphView`。
- 新增 `cardsContainerViewport.ts`：
  - `cardsContainerIdsInViewport(nodes, viewport, bounds)` 计算当前视口内 container id。
  - 仅使用 node position + style width/height + viewport x/y/zoom。
- `CardsGraphView` 新增 refs：
  - `autoExpandedLayerContainerIdsByLayerRef`: 记录 zoom 自动展开的 container。
  - `manualCollapsedLayerContainerIdsByLayerRef`: 记录高 zoom 阶段用户手动收起的 container，避免立即重开。
- `handleViewportMove` 在 layer overview 下：
  - debounce 180ms。
  - zoom > 1.0: 展开视口内 collapsed container，写入 auto-expanded ref。
  - zoom < 0.6: 从 expanded set 中移除 auto-expanded ids，清空 auto/manual refs。
- `toggleLayerContainer` 更新 manual/auto refs：
  - 手动收起时移出 auto-expanded，并加入 manual-collapsed。
  - 手动展开时移出 manual-collapsed，不加入 auto-expanded。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | viewport 几何 helper | AFK | — | US-3 | 单测 |
| S-2 | Canvas bounds 传递 | AFK | S-1 | US-1 | 类型检查 |
| S-3 | GraphView auto/manual 状态 | AFK | S-1/S-2 | US-1/US-2 | 单测 + 浏览器冒烟 |
| S-4 | 部署验证 | AFK | S-3 | 全部 | 3000 冒烟 |

## 5. 变更点清单

- `CardsGraphCanvas` viewport callback 增加 bounds。
- `CardsGraphView` 扩展 zoom handling。
- 新增 `cardsContainerViewport.ts` 和测试。
- 更新任务文档。

## 6. 接口 / 数据结构 / 配置变更

- 接口变更: 无后端接口变更。
- 数据结构变更: 前端组件内部 callback 参数增加 optional bounds。
- 配置变更: 无。

## 7. 兼容性影响

- optional bounds 参数兼容现有调用。
- 只在 Cards structural layer overview 生效。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 频繁 setState | 缩放卡顿 | debounce；无新增 id 时不更新 state | 浏览器缩放手感 |
| helper 几何误判 | 展开不符合视口 | 单测覆盖内/外/交界 | DOM 验证 expanded count |

## 9. 回滚方案

1. 回滚本任务 commit。
2. 重新部署 frontend。
3. 验证 container 手动展开和搜索传播仍正常。

## 10. 验证方案

- `npm test -- ua-cards-container-viewport.test.ts ua-cards-container-search.test.ts ua-cards-layer-containers.test.ts`
- `npm test`
- `npm run build`
- 3000 Puppeteer: 进入 Shared Packages，设置 viewport zoom > 1.0 后至少一个视口内 container 自动展开；缩回 < 0.6 后自动展开项收起。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: layer overview container zoom auto-expand/hysteresis。
