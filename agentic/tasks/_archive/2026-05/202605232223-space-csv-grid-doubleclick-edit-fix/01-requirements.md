# 需求分析

## 背景
Space 模块 CSV grid 视图出现交互不一致：用户双击单元格无法进入编辑模式；但 `Enter`/`F2`（已聚焦后）可进入，单击聚焦后再单击也可进入。该问题影响常见表格编辑习惯。

## 目标
- 修复“未预先聚焦时双击单元格无法进入编辑”的问题。
- 保持既有键盘与编辑行为不回归：`F2`/`Enter`、`Esc`/`Tab`/`Shift+Tab`/`Shift+Enter`、方向键、IME 组合输入、`readOnly` 守门、撤销/重做。
- 保持“单击两次进入编辑”的路径可用，并与双击行为语义对齐。

## 非目标
- 不重构 CSV 状态模型。
- 不改动 `CsvEditor.tsx`、`SpaceEditorHost.tsx`、`_lib/csv-state.ts`、`_hooks/use-space-file.ts`。
- 不引入新依赖。

## 输入与输出
- 输入：用户在 CSV grid 单元格上进行单击、双击、键盘编辑相关操作。
- 输出：事件链在双击场景下可稳定进入编辑态，并保持其他交互语义不变。

## 影响范围
- 主要文件：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/CsvGrid.tsx`
- 计划新增/更新测试：`web/app/src/__tests__/space/` 下 CSV grid 交互回归测试。

## 约束
- 先证据后修复：先采集真实事件顺序，再定根因。
- 必须通过：`npx tsc --noEmit`、`npx vitest run src/__tests__/space/`（在 `web/app` 目录执行）。

## 风险
- 事件时序修复可能影响现有“单击两次进入编辑”与 blur 提交流程。
- React 18 批处理与虚拟表格（`react-virtuoso`）渲染时序可能导致测试与真实浏览器行为偏差，需要在测试里明确验证症状级行为。

## 验收标准
- 未聚焦单元格双击后立即出现输入框并进入编辑。
- 单击后再次单击仍可进入编辑。
- `F2`/`Enter` 进入编辑行为不变。
- 编辑态 `Esc`/`Tab`/`Shift+Tab`/`Enter`/`Shift+Enter` 与方向键行为不回归。
- IME 组合输入守门不回归。
- `readOnly` 下不可进入编辑。
- 撤销/重做行为不变。
