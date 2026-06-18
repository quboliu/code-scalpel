# 设计方案

## 候选方案

### 方案 A：直接重写 InfoPanel 成 UA NodeInfo 结构

优点：视觉差异最小。

缺点：会覆盖现有关系解释、内聚性指标和代码打开逻辑，风险较大。

### 方案 B：新增身份卡组件，嵌入现有 InfoPanel 顶部

优点：保留当前稳定功能；可以逐步对齐 UA 的 NodeInfo 阅读结构；与现有关系面板兼容。

缺点：不是一次性完全替换 UA NodeInfo。

## 最终方案

采用方案 B：

- 新增 `NodeIdentityCard` 内部组件。
- 复用 `cardsComplexityForSelection` 生成复杂度 badge。
- 按 selection kind 生成：
  - type label
  - title / subtitle
  - summary
  - path
  - connection stats
- 在 layer/package/file/symbol 四个分支的 MetricGrid 前渲染身份卡。
- 文件和符号保留现有 `Open code` 按钮。
- 样式新增 `nodeIdentityCard`、`nodeIdentityBadges`、`nodeIdentitySummary`、`nodeIdentityPath`、`nodeIdentityStats` 等。
- locale 新增：`identity`、`summary`、`complexity`、`sourcePath`、`children`、`related`。

## 验证方案

- `npm run lint`
- `npx tsc --noEmit`
- `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx`
- `npm run build`
- 部署到 3000。
- 用 `frontend-verify` 点击一个 layer/package/file/symbol，确认身份卡出现，console error 为 0。
