本次 Space CSV Live 编辑功能的实施方案设计精良，虚拟化与状态流的集成度高。以下是对重点审视维度的 review 反馈，按严重度分类：

### 🔴 必修 (Critical Fixes)

1. **MouseDown `preventDefault` 破坏原生 Selection 与 Focus 同步**
   * **问题**：在 `CsvGrid.tsx` 的 `onMouseDown` 中，对非编辑态单元格无条件调用了 `event.preventDefault()`。这会导致用户**无法用鼠标拖拽选中并复制**单元格内的文本。同时，它阻止了正在编辑的 `<input>` 触发原生的 `blur` 事件。若点击其他单元格，蓝框焦点已转移，但原单元格的 `<input>` 仍然留在 DOM 中且占着键盘焦点，导致 UI 焦点状态彻底失真。
   * **修复建议**：避免在 `onMouseDown` 中全局 `preventDefault()`；或在切换焦点时，手动检测并触发前一个单元格的 `commitEdit`。

2. **Stringify 时机不合理（未达成 $O(1)$ 编辑性能）**
   * **问题**：虽然实现了行级的 structural sharing，但 `commitState` 在每次单元格提交时仍然同步调用了 `serialize(next)` (即全表 stringify $O(N \times M)$) 并触发了 `setDraft`。这完全违背了设计文档中“将 stringify 延迟到 `autosave` 时通过 `flush()` 钩子触发”的性能决断。在 10k 行大表编辑时，每次敲击确认仍会引起主线程同步阻塞，造成明显的输入延迟。
   * **修复建议**：应按设计文档实现 `registerFlush` 协议，使编辑期间仅进行 React 状态更新，推迟到 `autosave` 前夕或组件销毁时再进行统一的序列化。

### 🟡 建议 (Suggestions)

1. **只读状态下的撤销快捷键越权**
   * `onGridKeyDown` 中的 `Ctrl+Z / Y` 快捷键未校验 `readOnly` 状态。虽然只读模式下编辑按钮已禁用，但用户仍可通过快捷键在内存中触发 `undo()` / `redo()` 修改当前表格状态。
2. **多行文本编辑的局限性**
   * 非编辑态采用 `whitespace-pre-wrap` 完美支持了多行展示；但编辑态采用的是 `<input>` 单行输入框，导致用户无法在编辑时换行（回车直接提交了），且对已有换行的长文本编辑体验极差。建议对于包含换行或长文本的单元格，编辑时切换为 `<textarea>`。

### 🟢 通过点 (Approved)

* **行级 Structural Sharing 实现正确**：`setCell` 仅对变动行深拷贝，未改动行保持引用不变，完美避开了无关行的 React 重渲染。
* **TableVirtuoso 与 Isolation 完美兼容**：利用 `flex h-full flex-col` 约束搭配 `min-h-0 flex-1` 的 Virtuoso 容器，成功实现了流畅的局部滚动隔离，未破坏父链的页级滚动限制。
* **撤销栈控制精准**：利用 `slice` 巧妙截断，保证了撤销和重做双栈最大深度始终为 50。
* **IME 录入处理妥当**：通过双重保险（`nativeEvent.isComposing` 与 React 绑定的 `composingRef`）有效拦截了拼音输入法过程中的 Enter 确认事件。
