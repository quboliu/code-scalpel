# 03 方案设计

## 文档信息

- Task ID: 202606191011-ua-cards-container-focus-fit
- 需求标题: Cards container 展开后视口聚焦
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 对齐 UA 的 pending focus container 行为。
- 保持 Cards 现有本地 state 架构，不引入全局 store。
- 验证以真实浏览器几何为准。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | container click 后立即 `fitView` | 简单 | node 可能还没 materialize | 否 |
| B | Canvas 组件等待 node ready 后 `setCenter` | 稳定，复用现有模式 | 只居中，不自动按 bounds 计算最佳 zoom | 是 |
| C | 搬 UA store 的 pendingFocusContainer | 更完整 | 当前改动过大 | 否 |

## 3. 最终方案

- `CardsGraphView` 新增 `pendingContainerFocusId`。
- `toggleLayerContainer` 只有从 collapsed -> expanded 时设置 pending focus；折叠时不设置。
- active layer/package 切换时清理 pending focus。
- `CardsGraphCanvas` 新增 `containerFocusNodeId` 和 `onContainerFocusDone` props。
- 新增 `ContainerFocusFitView`：等待 `getNode(containerId)` ready，读取 node size，`setCenter(centerX, centerY, { zoom, duration })`，然后清理 pending。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | pending focus state | AFK | — | US-1, US-2 | 单测/构建 |
| S-2 | Canvas fit component | AFK | S-1 | US-1 | puppeteer 几何验证 |
| S-3 | 部署验证 | AFK | S-2 | 全部 | 3000 冒烟 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | pending focus state | 展开 container 时记录待聚焦 id |
| 代码 | `ContainerFocusFitView` | React Flow node ready 后居中 |
| 文档 | 任务文档 | 记录验证 |

## 6. 接口 / 数据结构 / 配置变更

- 接口变更: 无。
- 数据结构变更: 无持久化变更，仅前端运行时 state。
- 配置变更: 无。

## 7. 兼容性影响

- 向后兼容: 是。
- 前端兼容: 仅 Cards structural graph view 受影响。
- 数据兼容: 无。
- 部署兼容: 只需重新部署前端。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 视口重复跳动 | 用户体验差 | focus done 后清理 pending | puppeteer 二次等待 |
| fit 与 tour 冲突 | 导览定位异常 | tour 高亮时跳过 container focus | tour 回归测试 |

## 9. 回滚方案

1. 回滚本任务 commit。
2. 重新部署前端。
3. 冒烟验证 Cards 视图。

## 10. 验证方案

- `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-detail-level.test.tsx`
- `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-model.test.ts ua-cards-navigation-history.test.ts ua-cards-parity-smoke.test.tsx ua-cards-detail-level.test.tsx ua-cards-zoom-expand.test.ts`
- `npm run build`
- 3000 frontend-verify：点击 container 后测量 expanded container 中心距 viewport 中心。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只做展开后视口聚焦。
- 需补充事项: 后续再做 UA 的 size memory / async Stage 2 relayout。
