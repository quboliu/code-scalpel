# 现状分析

## 当前实现位置

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDiffOverlay.ts`
  - `parseCardsDiffFilesFromSearch` 读取 URL 参数和 localStorage。
  - `buildCardsDiffOverlay` 根据变更文件标记 changed / affected 节点和相关关系。
  - `buildCardsDiffAnalysisMarkdown` 生成差异影响 Markdown。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsDiffOverlay.ts`
  - 初始化时读取 URL / localStorage。
  - 暴露 `diffMode`、`overlay`、changed / affected 节点集合和 toggle。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsDiffToggle.tsx`
  - 只有 Diff ON/OFF 开关和图例。
  - 没有文件输入、保存或清空入口。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHeader.tsx`
  - 将 diff hook 输出传给 `CardsDiffToggle`。
- `web/app/src/__tests__/codesets/ua-cards-diff-overlay.test.ts`
  - 覆盖 URL/localStorage 解析、overlay 标记和 Markdown 导出。

## 关键路径

1. 页面加载 Cards 模型。
2. `useCardsDiffOverlay(model)` 从 URL / localStorage 得到 `changedFiles`。
3. `buildCardsDiffOverlay(model, changedFiles)` 计算差异覆盖。
4. `CardsGraphView` 将 changed / affected 标记写入节点数据和摘要面板。
5. `CardsDiffToggle` 控制图中差异高亮是否开启。

## 已知问题

- 用户不能在页面中直接输入或更新 changed files。
- localStorage 只能作为隐藏输入来源，用户不可见、不可编辑。
- 清空差异只能通过改 URL / 清浏览器缓存间接完成。

## 上下游影响

- 上游真实 diff 来源后续可以写入同一个 changed files 输入模型。
- 下游摘要、导出、图中高亮无需改造，只要 hook 能更新 `changedFiles`。
