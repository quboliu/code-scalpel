# 01 需求分析

## 任务编号
`202606200414-ua-cards-knowledge-content-legend`

## 背景
UA Cards parity 切片 β，包含两个独立改动：
- **M2**：知识节点 `meta.content` 原始内容预览（对齐 UA `NodeInfo.tsx` 第 123–133 行）
- **X2**：`CardsLayerLegend` 全层可滚动显示（去除 `slice(0, 3)` 截断与 "+N more" 计数）

## 目标
- M2：`CardsKnowledgeInfoPanel` 在 `content` 存在时展示内容预览块，截断至 1500 字符，超长可通过 Show More / Show Less 按钮展开收起
- X2：`CardsLayerLegend` 展示所有层，依赖 `layerLegendItems` 的横向 `overflow-x: auto` 实现滚动，不再截断

## 非目标
- 不修改图谱数据层与 API
- 不做部署与容器操作

## 验收标准
1. `CardsKnowledgeInfoPanel` 仅当 `node.meta.content` 存在时渲染内容预览块
2. 内容超 1500 字时仅显示前 1500 字，出现 Show More 按钮；点击后展开全文并切换为 Show Less
3. `CardsLayerLegend` 无论层数多少均渲染全部层，不出现 "+N" 文字
4. 新增 vitest 全绿，`npm run build` 通过

## 影响范围
- `components/panels/CardsKnowledgeInfoPanel.tsx`
- `components/CardsLayerLegend.tsx`
- `cards.module.css`
- `lib/locales.ts`（增加 `contentPreview` / `showMore` / `showLess` 键）
- `__tests__/codesets/ua-cards-knowledge-info-panel.test.tsx`（新增 4 项测试）
- `__tests__/codesets/ua-cards-layer-legend.test.tsx`（替换旧行为测试，新增 2 项测试）
