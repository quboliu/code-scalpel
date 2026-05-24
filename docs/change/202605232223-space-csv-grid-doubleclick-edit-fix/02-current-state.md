# 现状分析

## 关键实现位置
- `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/CsvGrid.tsx`

## 关键代码路径
- `renderCell(r, c)` 在 `td/th` 同时绑定：
  - `onMouseDown`：
    - `isEditing` 时 return
    - `isFocused && !readOnly` 时 `startEdit(r, c)`
    - 否则 `setFocus({ r, c })`
  - `onDoubleClick`：`!readOnly` 时 `startEdit(r, c)`
- `startEdit` 会同步设置：`focus`、`editing`、`editingValue`。
- 编辑态渲染 `<input autoFocus ... onBlur={commitEdit(null)} />`。

## 数据流与调用链
- 鼠标事件 -> `focus/editing` 状态更新 -> React 重渲染 cell -> 若进入编辑态则挂载 input 并自动聚焦。
- 键盘路径由 `onGridKeyDown`（`F2/Enter`）进入 `startEdit`，与鼠标路径共用同一编辑入口。

## 已知问题
- 用户报告：双击无法进入编辑；但“单击聚焦再单击”与“键盘 F2/Enter”可进入。
- 初步观察表明问题集中在鼠标事件顺序与重渲染时序，需以事件日志确认。

## 上下游影响
- 上游：Space 容器与 draft 同步逻辑（本次不改）。
- 下游：CSV 内容提交仍走 `commitEdit -> setCell -> commitState -> debounce setDraft`。
- 相关约束：不可修改 `_lib/csv-state.ts`、`_hooks/use-space-file.ts`、`CsvEditor.tsx`、`SpaceEditorHost.tsx`。

## 证据采集计划
- 在测试环境中记录同一单元格的 `mousedown/click/dblclick` 与编辑态挂载顺序。
- 使用该证据确认根因，再实施最小修复与回归测试。
