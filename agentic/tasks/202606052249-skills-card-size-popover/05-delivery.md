# 交付总结与闭环

task: 202606052249-skills-card-size-popover
状态：已闭环

## 任务目标

把 `/skills` 工具栏里那个又丑又原始的「4列▾」数字下拉重新设计成更优雅的控件。

## 变更说明

单文件改动：`web/app/src/app/(dashboard)/skills/page.tsx`

1. **拆轴**：原三段胶囊 `[网格 | 4列▾ | 列表]` 把「模式」和「密度」混在一起。
   现拆成两个独立控件：
   - 模式胶囊 `[网格 | 列表]`（去掉中间数字下拉）
   - 独立「卡片大小 · 大/中/小 ▾」按钮（DropdownMenu 承载 popover）
2. **语义化密度**：用「大/中/小」语义代替裸数字列数：
   大→3 列 / 中→4 列 / 小→5 列。popover 内每档配一个**密度缩略图**
   （列越多迷你卡片条越细），所见即所得 + 选中态 Check。
3. **状态正交**：列表视图下「卡片大小」不适用 → 按钮 disabled + opacity 0.6 + not-allowed。
4. 新增 `CARD_SIZE_OPTIONS` 常量、`cardSizeLabel()` 工具、`DensityThumb` 缩略图组件；
   删除不再引用的 `SKILL_GRID_COLUMN_OPTIONS`；import 增 `Grid2x2`。

底层状态/持久化零改动：`layoutMode`/`gridColumns`、localStorage `{mode,columns}`、
`getSkillGridClass()` 全部沿用，回滚面仅此一文件 diff。

## 闭环验收

- 已完成项：UI 重设计 + tsc 0 error + puppeteer 症状级验证全绿（见 04）。
- 未完成项：无。
- 验证证据：/tmp 截图 default/popover/compact(5列)/list 四张 + DOM 量测
  （5 列、localStorage 持久化、列表禁用、0 console error）。

## 备注

`@radix-ui/react-popover` 虽在 deps，但无 shadcn 包装且会扩面，本次复用既有
`DropdownMenu`（选中即关闭，正好契合密度选择交互），不新增 ui 组件、不引新依赖。
