## 复核结论（4 项）

1. **commit O(1) 改造**：**✅ 修复**  
   `CsvGrid.tsx` 的 `commitState` 已去掉 `stringify`，改为仅 `setState + pendingFlushRef=true`；新增 `useEffect` 在 `state` 变化时 200ms debounce 后再 `serialize(state)` 并 `setDraft`，并且有 `lastSerializedRef` + `pendingFlushRef` 双保险，避免自写 draft 回写触发状态回退。

2. **`onMouseDown` preventDefault**：**✅ 修复**  
   `renderCell` 中仅保留 `onMouseDown` 逻辑，没有 `event.preventDefault()`，与注释一致，恢复原生 selection/blur 行为。

3. **readOnly 下 Ctrl+Z/Y 越权**：**✅ 修复**  
   `undo/redo` 入口已加 `if (readOnly) return`；工具栏按钮也有 `disabled={readOnly}`，方向正确。

4. **`CsvEditor` 移除 unused content，并同步 Host**：**✅ 修复**  
   `CsvEditor` props 中不再有 `content`，`SpaceEditorHost` 的 csv 分支也已同步去掉该参数。

---

## 新问题排查（并发/竞态）

- **200ms debounce + pending 协同**：整体逻辑完整，`flushTimerRef` 在每次状态变更时清理重置，避免连发重复序列化。  
- **潜在边界**：`pendingFlushRef=true` 时会跳过外部 `draft` 变化（`useEffect([draft])`），若存在真正外部协同写入，可能被短暂吞掉，本地 200ms 最终 flush 会覆盖远端写入。  
- **undo 的 pending 设置**：`undo/redo` 都明确 `pendingFlushRef.current = true`，可触发 flush。  
- **cleanup**：`useEffect(() => clearTimeout, [])` 覆盖卸载场景；不过未 flush 时卸载会导致该窗口内未提交草稿丢失（行为可接受，需视是否可接受确认）。
