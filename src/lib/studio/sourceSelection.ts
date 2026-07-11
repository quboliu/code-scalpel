/* 选区引用（add to chat）：源码 / Live / 阅读视图选中文本 → AI 面板上下文引用。
   本文件是纯逻辑层（行号计算 / 引用命名 / 去重 id），浮动 UI 见
   components/studio/SelectionToChat.tsx，接线见 CanvasPane / StudioShell。 */

export type SourceSelectionPayload = {
  /** 选中的源码文本。CM6 取 state 真值（Live 模式下 DOM 选区是渲染文本，不忠实）；
      DSL textarea 取 value 切片；阅读视图取 DOM 选区文本。 */
  text: string
  /** 源码行号（1-based，含端点）。阅读视图无源码映射时缺省。 */
  startLine?: number
  endLine?: number
}

/** 提供「当前活动选区」的探针，由 CanvasPane 注册、StudioShell 的 ⌘L 消费。 */
export type SourceSelectionProvider = () => SourceSelectionPayload | null

/** offset 切片 [from, to) 在全文中的行号范围（1-based，含端点）。
    尾随换行归属其终结的行：选中 "abc\n" 是 L1，不是 L1-L2。 */
export function lineRangeOfSlice(fullText: string, from: number, to: number): { startLine: number; endLine: number } {
  const countLines = (end: number) => {
    let n = 1
    for (let i = 0; i < end && i < fullText.length; i++) {
      if (fullText.charCodeAt(i) === 10) n++
    }
    return n
  }
  const startLine = countLines(from)
  const endLine = countLines(Math.max(from, to - 1))
  return { startLine, endLine: Math.max(startLine, endLine) }
}

/** 引用 chip 显示名：`profile.md · L12-L24`（单行 `L12`；无行号则「选中片段」）。 */
export function selectionRefLabel(nodeName: string, sel: SourceSelectionPayload, zh: boolean): string {
  if (sel.startLine == null || sel.endLine == null) {
    return `${nodeName} · ${zh ? '选中片段' : 'selection'}`
  }
  const range = sel.startLine === sel.endLine ? `L${sel.startLine}` : `L${sel.startLine}-L${sel.endLine}`
  return `${nodeName} · ${range}`
}

/** 引用去重 id：同文件同行段同内容重复添加只保留一份；
    内容哈希让「同行段但文本已被编辑」算新引用。 */
export function selectionRefId(nodeId: string, sel: SourceSelectionPayload): string {
  let hash = 5381
  for (let i = 0; i < sel.text.length; i++) {
    hash = ((hash << 5) + hash + sel.text.charCodeAt(i)) | 0
  }
  return `${nodeId}#L${sel.startLine ?? '?'}-${sel.endLine ?? '?'}#${(hash >>> 0).toString(36)}`
}
