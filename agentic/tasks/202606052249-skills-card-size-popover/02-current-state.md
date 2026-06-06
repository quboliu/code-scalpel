# 现状分析

task: 202606052249-skills-card-size-popover

## 实现位置

`web/app/src/app/(dashboard)/skills/page.tsx`

## 关键状态与类型

- `type SkillLayoutMode = 'grid' | 'list'`（page.tsx:35）
- `type SkillGridColumns = 3 | 4 | 5`（page.tsx:36）
- `SKILL_GRID_COLUMN_OPTIONS = [3, 4, 5]`（page.tsx:43）
- state：`layoutMode` / `gridColumns`（page.tsx:106-107），初值 grid / 3。
- 持久化：`writeLayoutPreference(mode, columns)` 写 `{mode, columns}` 到
  `localStorage['skills.layoutPreference.v2']`（page.tsx:164-170），含 legacy 解析。

## 当前控件（待替换）

page.tsx:230-292 —— 一个 `inline-flex ... rounded-full border` 胶囊容器，内含：

1. `网格` 按钮（LayoutGrid 图标 + 文字），`setPreferredLayoutMode('grid')`
2. `DropdownMenu`：trigger 显示 `{gridColumns}列 ▾`，content 列出 3/4/5 列，
   `onSelect → setPreferredGridColumns(columns)`（强制切 grid 模式）
3. `列表` 按钮（List 图标 + 文字），`setPreferredLayoutMode('list')`

右侧紧跟搜索框（page.tsx:294-304），不动。

## 密度落地

`getSkillGridClass(columns)`（page.tsx:86-90）把 3/4/5 映射到 Tailwind 响应式
`grid-cols-*`。网格容器在 page.tsx:311 / 329 应用。**此函数不改。**

## 组件库

- DropdownMenu = shadcn 包装的 `@radix-ui/react-dropdown-menu`（已 import）。
- 图标 lucide-react；样式 Tailwind + `cn()`。
- `@radix-ui/react-popover` 虽已在 deps，但无 shadcn 包装文件，且会扩大改动面；
  本任务复用 DropdownMenu（选中即关闭，正好符合密度选择交互）。

## 已知约束

- 改动只动 230-292 这段控件 JSX，外加在 helpers 区新增一个密度缩略图小组件
  和 `CARD_SIZE_OPTIONS` 常量。状态/持久化/网格函数零改动 → 回滚面极小。
