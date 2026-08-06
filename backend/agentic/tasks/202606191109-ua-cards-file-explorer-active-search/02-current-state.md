# 现状分析

## 当前实现位置

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsFilesPanel.tsx`
  - 从 `model.files` 构建目录树。
  - 文件行单击延迟调用 `onReveal(file.nodeId)`，双击打开源码。
  - 本地维护 `expanded` 目录集合。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsSidebar.tsx`
  - 已接收当前 `selection`。
  - 文件 tab 渲染 `FilesPanel`，但未把 `selection` 传入文件面板。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts`
  - 已有 `fileExplorer` 基本文案：标题、空态、双击提示。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css`
  - 已有 `.fileTree`、`.fileTreeFolder`、`.fileTreeFile` 等基础样式。

## 关键路径

1. `CardsGraphPage` / 图谱交互产生 `CardsSelection`。
2. `CardsSidebar` 按 tab 渲染信息、文件或轨迹面板。
3. `FilesPanel` 使用 `model.files` 构建树并响应点击。
4. 点击文件行通过 `onReveal` 回到侧栏上层，切回 info tab。

## 已知问题

- 文件面板不知道当前选中的 file / symbol，因此不能高亮 active 文件。
- `expanded` 只响应用户点击，不会自动展开到当前文件。
- 没有搜索输入，文件多时只能手动展开浏览。
- 空态只有无文件路径，缺少搜索无结果态。
- 缺少针对文件树 active / search 行为的测试。

## 影响上下游

- 上游：`CardsSidebar` 需要传入当前 selection。
- 下游：`onReveal`、`onOpenCode` 合约不变。
- i18n：新增文案需同时补齐中英文 locale，避免类型结构不一致。
- 样式：仅添加文件树搜索、高亮和空态所需局部类名。
