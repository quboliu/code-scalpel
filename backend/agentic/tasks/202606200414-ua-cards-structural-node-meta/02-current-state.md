# 02 现状分析

## 类型层（已完备）
`cardsUaGraphTypes.ts` 中 `CardsUaGraphNode` 已声明：
```ts
tags: string[]          // 必填，所有节点
languageNotes?: string  // 可选
```
`cardsUaGraphGuards.ts` 中 `isCardsUaGraphNode` 已校验两个字段：
- `isStringArray(value.tags)`
- `isOptionalString(value.languageNotes)`

类型层和 guard 层均**无需改动**。

## Adapter 层（缺失）
`cardsUaCodeAdapter.ts` 中 `symbolFeature()` 构建 GeoJSON feature properties 时，只写入了 `symbolId / fileId / name / symbolKind / loc / degree / startLine / endLine`，**没有写 `tags` 和 `languageNotes`**。

## 模型层（缺失）
`cardsModel.ts` 的 `CardsSymbol` 类型**没有 `tags` / `languageNotes` 字段**。`parseGeoJSON` 的 symbol 解析也没有读取这两个属性。

## Locale 层（缺失）
`locales.ts` 的 `panel` 区块**没有 `languageNotes` / `tags` key**，中英文均无。

## 面板层（缺失）
`CardsSelectionInfoPanel.tsx` symbol 分支**没有渲染 languageNotes 可折叠块或 tags chips**。

## CSS 层（缺失）
`cards.module.css` **没有 `.languageNotesSection` / `.languageNotesToggle` / `.symbolTagList` 等类**。已有 `.knowledgeTagList` 可作为 tags chip 样式参考。

## 已有可复用样式
- `.knowledgeTagList` / `.knowledgeTagList span`：tags chip 样式（来自 `CardsKnowledgeInfoPanel`），结构与本切片完全一致，用同等语义的新 class 复用即可。
- `.sectionTitle`：section 标题样式，供 toggle 按钮视觉对齐参考。

## 数据链路影响范围
```
UA native JSON
  └─ parseCardsUaCodeGraph (guard 已完备)
       └─ adaptCardsUaCodeGraph
            └─ symbolFeature()       ← 需要透传 tags/languageNotes 到 properties
                 └─ buildUaCardsModel / parseGeoJSON
                      └─ symbol 解析  ← 需要从 props 读取
                           └─ CardsSymbol    ← 需要新增可选字段
                                └─ InfoPanel symbol branch  ← 需要渲染
```
