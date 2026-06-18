# 03 方案设计

## 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 完全照搬 UA 的 DOM query 监听 `data-id` | 接近源码 | 与 React Flow 回调重复，清理逻辑分散 | 不采用 |
| B | 在每个 Cards node 组件里内置 tooltip | 易拿到数据 | 每种节点重复逻辑，无法统一边统计 | 不采用 |
| C | 在 `CardsGraphCanvas` 用 React Flow node hover 回调集中管理 | 事实源集中、清理简单、适合现架构 | 与 UA 源码实现方式不同，但交互结果一致 | 采用 |

## 最终方案

- 新增 `CardsNodeTooltip.tsx`：
  - 接收 `tooltip` 数据与 `locale`。
  - 使用 fixed 定位和 pointer-events none。
  - 展示 eyebrow/type、label、detail、incoming/outgoing/total、metric、tags。
- 在 `CardsGraphCanvas` 内：
  - 用当前 `edges` 构建 `countsByNode`。
  - 通过 `onNodeMouseEnter/onNodeMouseMove/onNodeMouseLeave` 维护 hover 状态。
  - 不向上层泄露 hover 状态。
- CSS：
  - 延续 UA glass-heavy 风格。
  - 保证浅色主题可读。

## 兼容性

- 不改 `CardsGraphView` 传入接口以外的行为。
- 不改节点点击。
- 不改现有边装饰和选中逻辑。

## 验证方案

- `git diff --check`
- `cd web/app && npm run test -- ua-cards-node-tooltip ua-cards-model geojson-api`
- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`
- 部署 3000
- Puppeteer hover 第一个 React Flow node，断言 tooltip 出现并截图。
