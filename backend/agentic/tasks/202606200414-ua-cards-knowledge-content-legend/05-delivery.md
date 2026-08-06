# 05 交付总结

## 任务状态：已闭环

## M2：知识节点 content 原始内容预览

对齐 UA `NodeInfo.tsx` 第 123–133 行的行为，在 `CardsKnowledgeInfoPanel` 加入内容预览块：

- 仅当 `node.meta.content`（透过 `stringMeta()` 取值）非空时渲染
- 截断至 1500 字符，超长时显示省略号及 Show More 按钮
- 点击 Show More 展开全文，切换为 Show Less；再次点击收起
- 使用 `useState` 管理展开状态（`showFullContent`）
- 本地化 key 已加入 zh 与 en 两份 locale：`contentPreview` / `showMore` / `showLess`

## X2：LayerLegend 全层可滚动

- 移除 `orderedLayers.slice(0, 3)` 截断与 `hiddenLayerCount` 计算
- 移除 "+N more" 的 `<span>` 渲染
- 直接用 `orderedLayers.map(...)` 渲染所有层
- 横向滚动由既有 `.layerLegendItems { overflow-x: auto; scrollbar-width: none }` 承接，无需额外布局改动

## 新增 CSS 类（cards.module.css）
| 类名 | 作用 |
|---|---|
| `.knowledgeContentPreview` | 内容预览区域的 flex 列容器 |
| `.knowledgeContentPreviewText` | 内容文字块，`max-height: 220px; overflow-y: auto; font-family: monospace; white-space: pre-wrap` |
| `.knowledgeContentEllipsis` | 截断省略号，颜色 `--ua-text-muted` |
| `.knowledgeContentToggle` | Show More / Show Less 按钮 |

## 测试
- 新增 4 项 M2 vitest（content 无/短/长截断/展开收起）
- 替换 1 项 X2 测试（旧 "keeps compact" → 新 "shows all layers"），新增 1 项"超 3 层全显"
- 2 个测试文件共 12 项用例全绿
- `npm run build` 通过

## 边界说明
- `CardsLayerLegend` 去除了 `layerLegendMore` class 的使用，该 CSS 规则仍保留在 `cards.module.css` 中（其他切片可能引用），不做删除
- 并行切片注意：本次在 `cards.module.css` 新增四个 `.knowledgeContent*` 类，位于 `.knowledgeExcerpt` 与 `.knowledgeMetaList` 之间；合并时如有冲突请以本次新增内容为准
