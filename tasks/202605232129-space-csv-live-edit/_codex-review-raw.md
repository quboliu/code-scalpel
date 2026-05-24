## 🔴 必修

1. **编辑期 stringify 仍是 O(N×M) 高频执行（未实现增量序列化目标）**  
   文件 `CsvGrid.tsx:41-49`，`commitState` 每次状态提交都会 `serialize(next)`，并把全文 `draft` 回传。  
   这会在逐字编辑时触发整表序列化，行级 sharing 优化只能减轻 React 重渲染成本，未解决主瓶颈。与设计“编辑期 O(1，autosave 前 stringify 一次”不一致，回归明显。

2. **readOnly 路径仍可被撤销改写数据**  
   `CsvGrid.tsx` 的 `onGridKeyDown` 对 `Ctrl/Cmd+Z/Y` 未判断 `readOnly`，会走 `undo/redo`，即使未开放编辑输入。  
   更严重的是 `SpaceEditorHost.tsx` 调用 `<CsvEditor ...>` 时未传 `readOnly` 属性，说明该保护链路未闭环，readOnly 开关多数场景下形同未接通。

## 🟡 建议修

1. **`onMouseDown` 全量 `preventDefault` 会影响原生交互语义**  
   `renderCell` 中对每个单元格 `onMouseDown` 都 `preventDefault`。这会抑制默认 focus/selection 行为，可能影响复制、拖选、点击聚焦路径（尤其是从未聚焦状态下首次点击后仍靠键盘导航场景）。

2. **键盘行为边界有少量不一致**  
   - `onGridKeyDown` 没有处理编辑模式以外的 `Tab`/`Shift+Tab`/`Esc` 等，可能与“全键盘”预期存在分歧。  
   - `onCellInputKeyDown` 已正确用 `nativeEvent.isComposing` + `composingRef` 拦截，但 `readOnly` 下仍建议统一阻断键盘写入分支，避免未来遗漏。

3. **接口/清理问题**  
   `CsvEditor.tsx` 仍保留 `content` 入参但未使用；若项目启用严格无用参数检查可能触发静态检查噪音，也增加审阅成本。

4. **测试覆盖不完整**  
   `csv-state.test.ts` 只覆盖状态层逻辑（11 条），但未覆盖 `CsvGrid` 的核心交互（单击进入、双击/F2、IME、撤销边界、readOnly、`TableVirtuoso` 的 `computeItemKey` 与数据切片一致性）。这类缺口会让关键路径回归难以捕捉。

## 绿点（通过）

1. `csv-state.ts` 的行级 sharing 方向正确：改行新数组、其它行引用复用，且 `rowIds` 与 `rows` 解耦，`remove/add` 列保持稳定引用。  
2. `CSV` 解析与序列化边界（空值、宽窄行、引号/换行、多字节长度）有基本单测覆盖，基础兼容性尚可。  
3. `TableVirtuoso` 用法基本合理：`data={state.rows.slice(1)}` 与 `computeItemKey(index + 1)` 对齐 header 与正文行映射。
