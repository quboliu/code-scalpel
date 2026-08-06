# 02 现状分析

## 渲染链

`/diagram-sets` → `app/(dashboard)/diagram-sets/page.tsx:311`「图范式」Tab → `DiagramParadigmWorkspace` → `DiagramParadigmCard`（`components/diagram-paradigm/DiagramParadigmWorkspace.tsx:230-297`）。

## 卡片现状（DiagramParadigmCard:241-296）

- L241：`grad = coverGradient(paradigm.id || paradigm.slug)`；import 在 L42。
- L254-259：72px 渐变 Hero，内联 `linear-gradient`，居中 `GitFork h-8 w-8 text-white`（**白图标依赖色条背景，去色条须改中性色**）。
- L260-279：body —— 标题 + visibility Badge（justify-between）、`EngineBadge`、摘要、版本页脚；button 外层 `min-h-[196px]`。
- L281-296：右上 `right-2 top-2` 绝对定位 Fork 按钮，`opacity-0 group-hover:opacity-100`（仅 public/system，hover 出现）。**去 hero 后标题行上移，Badge 与此按钮会在 hover 时抢位 → 标题行需留右内边距。**

## coverGradient 全仓引用

doc-collections 两处已于 `202606050108` 移除。本页 L241 是最后一个 app 引用；移除后仅剩 `__tests__/doc-collections/tag-color.test.ts`（保留）。

## 注意

- `GitFork` 已 import（L258/293 用）；`useMemo` 删 grad 后仍 3 处，import 保留。
