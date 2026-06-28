import {
    bracketMatching,
    defaultHighlightStyle,
    syntaxHighlighting,
    syntaxTree,
} from '@codemirror/language'
import { StateField, type Extension, type Range } from '@codemirror/state'
import {
    Decoration,
    type DecorationSet,
    EditorView,
    ViewPlugin,
    type ViewUpdate,
    WidgetType,
    drawSelection,
    dropCursor,
    highlightActiveLine,
} from '@codemirror/view'
import type { EditorState } from '@codemirror/state'
import type { SyntaxNode, SyntaxNodeRef } from '@lezer/common'

/**
 * Obsidian 式 Live Preview 装饰层（spike S-1）。
 *
 * markdown 永远是文本真源；本层只在 Live 模式叠装饰：
 *   - 内容用 Decoration.mark 加样式（粗/斜/码/标题字号）；
 *   - 语法符号（**、`、# ）用 Decoration.replace({}) 隐藏；
 *   - 光标/选区落在元素内时跳过隐藏，露出源码供编辑（Obsidian 揭开）。
 *
 * 设计取自 codex 独立方案，重构为独立模块并补 IME composing 守卫。
 * spike 范围：标题（ATX+Setext）、粗体、斜体、行内代码——IME 风险最低的 inline 路线。
 */

const hiddenSyntax = Decoration.replace({})
const strongMark = Decoration.mark({ class: 'cm-md-strong' })
const emphasisMark = Decoration.mark({ class: 'cm-md-em' })
const inlineCodeMark = Decoration.mark({ class: 'cm-md-code' })

const headingLines = [
    null,
    Decoration.line({ class: 'cm-md-h1' }),
    Decoration.line({ class: 'cm-md-h2' }),
    Decoration.line({ class: 'cm-md-h3' }),
    Decoration.line({ class: 'cm-md-h4' }),
    Decoration.line({ class: 'cm-md-h5' }),
    Decoration.line({ class: 'cm-md-h6' }),
] as const

function headingLevel(name: string): number | null {
    // spike 仅做 ATX 标题；Setext（title\n---）需单独隐藏 underline 行，
    // 留作后续增量，避免半实现（codex 复审 #2）。
    const atx = /^ATXHeading([1-6])$/.exec(name)
    if (atx) return Number(atx[1])
    return null
}

function selectionTouches(state: EditorState, from: number, to: number): boolean {
    for (const range of state.selection.ranges) {
        if (range.empty) {
            // 空光标含边界揭开（便于在元素首尾落点编辑）
            if (range.from >= from && range.from <= to) return true
        } else if (range.from < to && range.to > from) {
            // 非空选区用半开区间，避免相邻选区过度揭开（codex 复审 #3）
            return true
        }
    }
    return false
}

function lineTouchesSelection(state: EditorState, from: number, to: number): boolean {
    for (const range of state.selection.ranges) {
        if (range.empty) {
            if (state.doc.lineAt(range.from).from === from) return true
        } else if (range.from < to && range.to > from) {
            return true
        }
    }
    return false
}

function childRanges(node: SyntaxNode, childName: string): Array<{ from: number; to: number }> {
    const out: Array<{ from: number; to: number }> = []
    const cursor = node.cursor()
    if (!cursor.firstChild()) return out
    do {
        if (cursor.name === childName) out.push({ from: cursor.from, to: cursor.to })
    } while (cursor.nextSibling())
    return out
}

function fallbackFenceSize(state: EditorState, ref: SyntaxNodeRef, size: number): number {
    if (size > 0) return size
    return state.doc.sliceString(ref.from, ref.to).match(/^`+/)?.[0].length ?? 1
}

/** 隐藏成对的 inline 标记、给中间内容加样式；光标在元素内则整体跳过（揭开）。 */
function addDelimitedInline(
    ranges: Array<Range<Decoration>>,
    state: EditorState,
    ref: SyntaxNodeRef,
    contentMark: Decoration,
    markerName: string,
    fallbackSize: number,
): boolean {
    if (selectionTouches(state, ref.from, ref.to)) return false

    const markers = childRanges(ref.node, markerName)
    let contentFrom = ref.from
    let contentTo = ref.to
    let markerRanges = markers

    if (markers.length >= 2) {
        contentFrom = markers[0].to
        contentTo = markers[markers.length - 1].from
    } else {
        const size = fallbackFenceSize(state, ref, fallbackSize)
        markerRanges = [
            { from: ref.from, to: Math.min(ref.from + size, ref.to) },
            { from: Math.max(ref.to - size, ref.from), to: ref.to },
        ]
        contentFrom = markerRanges[0].to
        contentTo = markerRanges[1].from
    }

    if (contentFrom >= contentTo) return false
    for (const m of markerRanges) {
        if (m.from < m.to) ranges.push(hiddenSyntax.range(m.from, m.to))
    }
    ranges.push(contentMark.range(contentFrom, contentTo))
    return true
}

function hideAtxHeadingMarkup(
    ranges: Array<Range<Decoration>>,
    state: EditorState,
    lineFrom: number,
    lineTo: number,
) {
    const text = state.doc.sliceString(lineFrom, lineTo)
    const start = /^(#{1,6})([ \t]+|$)/.exec(text)
    if (start) ranges.push(hiddenSyntax.range(lineFrom, lineFrom + start[0].length))
    const end = /[ \t]+#{1,}[ \t]*$/.exec(text)
    if (end?.index != null) ranges.push(hiddenSyntax.range(lineFrom + end.index, lineTo))
}

// ---- 表格 block widget（F1）----

/** 把 cell 文本里的 **粗** / *斜* / `码` 渲染成 DOM（textContent 安全，无 innerHTML）。 */
function renderInlineToFragment(text: string): DocumentFragment {
    const frag = document.createDocumentFragment()
    const re = /\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`/g
    let last = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)))
        if (m[1] != null) {
            const e = document.createElement('strong')
            e.textContent = m[1]
            frag.appendChild(e)
        } else if (m[2] != null) {
            const e = document.createElement('em')
            e.textContent = m[2]
            frag.appendChild(e)
        } else if (m[3] != null) {
            const e = document.createElement('code')
            e.className = 'cm-md-code'
            e.textContent = m[3]
            frag.appendChild(e)
        }
        last = m.index + m[0].length
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)))
    return frag
}

function splitTableRow(line: string): string[] {
    let s = line.trim()
    if (s.startsWith('|')) s = s.slice(1)
    // 末尾未转义的 | 才剥掉（codex 复审 P2：转义管道 \| 是 cell 内字面量）
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
    // 按"未被反斜杠转义的 |"切分，再还原 \| → |
    return s.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'))
}

function parseAlign(cell: string): 'left' | 'center' | 'right' {
    const c = cell.trim()
    const l = c.startsWith(':')
    const r = c.endsWith(':')
    if (l && r) return 'center'
    if (r) return 'right'
    return 'left'
}

/** 光标在表格外时把整块 markdown 表格替换为渲染后的 HTML 表；点击进入编辑（还原 markdown）。 */
class TableWidget extends WidgetType {
    constructor(
        readonly md: string,
        readonly from: number,
    ) {
        super()
    }
    eq(o: TableWidget) {
        return o.md === this.md && o.from === this.from
    }
    ignoreEvent() {
        return false
    }
    toDOM(view: EditorView): HTMLElement {
        const wrap = document.createElement('div')
        wrap.className = 'cm-md-table-wrap'
        const lines = this.md
            .split('\n')
            .map((l) => l.trim())
            .filter((l) => l.includes('|'))
        const table = document.createElement('table')
        table.className = 'cm-md-table'
        if (lines.length >= 1) {
            const headers = splitTableRow(lines[0])
            const aligns = lines.length >= 2 ? splitTableRow(lines[1]).map(parseAlign) : []
            const thead = document.createElement('thead')
            const htr = document.createElement('tr')
            headers.forEach((h, i) => {
                const th = document.createElement('th')
                if (aligns[i]) th.style.textAlign = aligns[i]
                th.appendChild(renderInlineToFragment(h))
                htr.appendChild(th)
            })
            thead.appendChild(htr)
            table.appendChild(thead)
            const tbody = document.createElement('tbody')
            for (let r = 2; r < lines.length; r++) {
                const cells = splitTableRow(lines[r])
                const tr = document.createElement('tr')
                cells.forEach((c, i) => {
                    const td = document.createElement('td')
                    if (aligns[i]) td.style.textAlign = aligns[i]
                    td.appendChild(renderInlineToFragment(c))
                    tr.appendChild(td)
                })
                tbody.appendChild(tr)
            }
            table.appendChild(tbody)
        }
        wrap.appendChild(table)
        // 点击 → 把光标放到表格首，触发"光标在内即还原 markdown"，进入编辑
        wrap.addEventListener('mousedown', (e) => {
            e.preventDefault()
            view.dispatch({ selection: { anchor: this.from } })
            view.focus()
        })
        return wrap
    }
}

function buildLivePreviewDecorations(view: EditorView): DecorationSet {
    const { state } = view
    const ranges: Array<Range<Decoration>> = []

    for (const viewport of view.visibleRanges) {
        syntaxTree(state).iterate({
            from: viewport.from,
            to: viewport.to,
            enter(ref) {
                // 表格由 tableField（StateField）负责；inline 不进表格子树，
                // 保证光标进表格时 cell 内 **/` 等也完整还原 markdown（codex 复审 P1）
                if (ref.name === 'Table') return false
                const level = headingLevel(ref.name)
                if (level) {
                    const line = state.doc.lineAt(ref.from)
                    // 标题字号恒应用：揭开源码时也按标题大小显示（含 #），不塌缩成正文。
                    ranges.push(headingLines[level]!.range(line.from))
                    // 仅在光标不在标题行时隐藏 # 标记；在行内则显示源码（仍是标题字号）。
                    if (!lineTouchesSelection(state, line.from, line.to)) {
                        hideAtxHeadingMarkup(ranges, state, line.from, line.to)
                    }
                    return false
                }
                // 嵌套支持（codex 复审 #1）：装饰成功（隐藏标记）时返回 undefined
                // 继续下探子节点，以处理 ***粗斜*** / **a `code` b** 等嵌套；
                // 被揭开（选区命中）时返回 false 停止整个子树，让源码完整显示、
                // 子节点不再局部隐藏。
                if (ref.name === 'StrongEmphasis') {
                    return addDelimitedInline(ranges, state, ref, strongMark, 'EmphasisMark', 2)
                        ? undefined
                        : false
                }
                if (ref.name === 'Emphasis') {
                    return addDelimitedInline(ranges, state, ref, emphasisMark, 'EmphasisMark', 1)
                        ? undefined
                        : false
                }
                if (ref.name === 'InlineCode') {
                    // 行内代码内容为字面量，无嵌套 markdown，处理后直接停子树
                    addDelimitedInline(ranges, state, ref, inlineCodeMark, 'CodeMark', 0)
                    return false
                }
                return undefined
            },
        })
    }
    return Decoration.set(ranges, true)
}

// 表格 block widget 必须走 StateField（CM6 不允许 ViewPlugin 提供 block 装饰）。
// 光标在表格内 → 还原 markdown 可编辑；否则整块替换为渲染后的 HTML 表。
function buildTableDecorations(state: EditorState): DecorationSet {
    const ranges: Array<Range<Decoration>> = []
    syntaxTree(state).iterate({
        enter(ref) {
            if (ref.name === 'Table') {
                const startLine = state.doc.lineAt(ref.from)
                // 实际表格行 = 从首行起"连续含 |"的行（codex 复审 P1）：避免 lezer
                // 把表格后无空行的普通文本并入 Table 节点，被 widget 隐藏却不渲染。
                const maxLine = state.doc.lineAt(ref.to).number
                let lastLineNo = startLine.number
                for (let n = startLine.number; n <= maxLine; n++) {
                    if (state.doc.line(n).text.includes('|')) lastLineNo = n
                    else break
                }
                const endLine = state.doc.line(lastLineNo)
                if (!selectionTouches(state, startLine.from, endLine.to)) {
                    const md = state.doc.sliceString(startLine.from, endLine.to)
                    ranges.push(
                        Decoration.replace({
                            widget: new TableWidget(md, startLine.from),
                            block: true,
                        }).range(startLine.from, endLine.to),
                    )
                }
                return false
            }
            return undefined
        },
    })
    return Decoration.set(ranges, true)
}

const tableField = StateField.define<DecorationSet>({
    create: (state) => buildTableDecorations(state),
    update(value, tr) {
        if (
            tr.docChanged ||
            !tr.startState.selection.eq(tr.state.selection) ||
            syntaxTree(tr.startState) !== syntaxTree(tr.state)
        ) {
            return buildTableDecorations(tr.state)
        }
        return value.map(tr.changes)
    },
    provide: (f) => EditorView.decorations.from(f),
})

const livePreviewPlugin = ViewPlugin.fromClass(
    class {
        decorations: DecorationSet
        constructor(view: EditorView) {
            this.decorations = buildLivePreviewDecorations(view)
        }
        update(update: ViewUpdate) {
            // IME composing 守卫：合成输入期间仅在文档真正变化时重算，
            // 不因 selectionSet 频繁churn 装饰（中文/日文输入坑）。
            if (update.view.composing && !update.docChanged) return
            if (
                update.docChanged ||
                update.selectionSet ||
                update.viewportChanged ||
                syntaxTree(update.startState) !== syntaxTree(update.state)
            ) {
                this.decorations = buildLivePreviewDecorations(update.view)
            }
        }
    },
    { decorations: (plugin) => plugin.decorations },
)

export const editorBaseTheme = EditorView.theme({
    '&': { height: '100%', backgroundColor: '#ffffff', color: '#0f172a' },
    '.cm-scroller': { overflow: 'auto' },
    '.cm-content': { minHeight: '320px', padding: '16px 20px', caretColor: '#0f172a' },
    '&.cm-focused': { outline: 'none' },
    // F2 选区"加入对话"浮动按钮（tooltip 内）
    '.cm-tooltip:has(.cm-add-to-chat-btn)': { border: 'none', background: 'transparent', boxShadow: 'none' },
    '.cm-add-to-chat-btn': {
        cursor: 'pointer',
        border: 'none',
        borderRadius: '8px',
        backgroundColor: '#0f172a',
        color: '#fff',
        fontSize: '12px',
        fontWeight: '500',
        padding: '4px 10px',
        boxShadow: '0 4px 14px rgba(15,23,42,0.25)',
        whiteSpace: 'nowrap',
    },
})

// Markdown editor text follows the /codesets typography baseline.
const THINGS_TEXT_FONT =
    '"Source Sans Pro", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
const THINGS_MONO_FONT =
    '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
const THINGS_TEXT_NORMAL = '#222222'
const THINGS_BLUE = '#2e80f2'
const THINGS_YELLOW = '#c98a1a'
const THINGS_RED = '#e83e3e'
const THINGS_PINK = '#d6336c'
const THINGS_CODE_BG = '#eceef1'

// Source 模式：同样用 /codesets 文本字体（与 Live 统一），裸 markdown 可读
const sourceTheme = EditorView.theme({
    '.cm-content': {
        fontFamily: THINGS_TEXT_FONT,
        fontSize: '14px',
        fontWeight: '400',
        lineHeight: '20px',
        color: THINGS_TEXT_NORMAL,
        letterSpacing: 'normal',
        WebkitTextStroke: '0',
    },
})

const liveTheme = EditorView.theme({
    // 排版对齐 /codesets：字体 / 14px / 行高 20px / 400 正文。
    '.cm-content': {
        fontFamily: THINGS_TEXT_FONT,
        fontSize: '14px',
        fontWeight: '400',
        lineHeight: '20px',
        color: THINGS_TEXT_NORMAL,
        letterSpacing: 'normal',
        WebkitTextStroke: '0',
    },
    '.cm-line': { paddingTop: '1px', paddingBottom: '1px' },
    '.cm-md-h1': { fontSize: '1.7em', fontWeight: '700', lineHeight: '1.3', padding: '0.5em 0 0.1em' },
    '.cm-md-h2': { fontSize: '1.5em', fontWeight: '700', lineHeight: '1.35', padding: '0.5em 0 0.1em' },
    '.cm-md-h3': { fontSize: '1.2em', fontWeight: '700', color: THINGS_BLUE, padding: '0.4em 0 0.05em' },
    '.cm-md-h4': { fontSize: '1.05em', fontWeight: '700', color: THINGS_YELLOW, padding: '0.3em 0 0' },
    '.cm-md-h5': { fontSize: '1em', fontWeight: '700', color: THINGS_RED, padding: '0.3em 0 0' },
    '.cm-md-h6': { fontSize: '0.95em', fontWeight: '700', color: '#888', padding: '0.3em 0 0' },
    '.cm-md-strong': { fontWeight: '700', color: THINGS_PINK },
    '.cm-md-em': { fontStyle: 'italic', color: THINGS_PINK },
    '.cm-md-code': {
        borderRadius: '4px',
        backgroundColor: THINGS_CODE_BG,
        color: THINGS_TEXT_NORMAL,
        fontFamily: THINGS_MONO_FONT,
        fontSize: '0.9em',
        padding: '0.08em 0.34em',
        WebkitTextStroke: '0', // 代码保持清晰，不随正文描边
    },
    // F1 表格（沿用 Things 风格的中性边框/表头）
    '.cm-md-table-wrap': { margin: '0.6em 0', overflowX: 'auto', cursor: 'text' },
    '.cm-md-table': { borderCollapse: 'collapse', width: '100%', fontSize: '0.95em' },
    '.cm-md-table th, .cm-md-table td': {
        border: '1px solid rgba(15,23,42,0.14)',
        padding: '6px 11px',
        textAlign: 'left',
        lineHeight: '1.5',
    },
    '.cm-md-table th': { backgroundColor: 'rgba(15,23,42,0.035)', fontWeight: '600' },
    '.cm-md-table tbody tr:nth-child(even)': { backgroundColor: 'rgba(15,23,42,0.015)' },
})

/** 共享基础扩展（两模式都用）。 */
export const sharedEditorExtensions: Extension = [
    editorBaseTheme,
    drawSelection(),
    dropCursor(),
    highlightActiveLine(),
    bracketMatching(),
    EditorView.lineWrapping,
    syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
]

export type DocViewMode = 'live' | 'source'

/** 按模式产出装饰扩展（放进 Compartment 切换）。 */
export function modeExtension(mode: DocViewMode): Extension {
    return mode === 'live' ? [liveTheme, livePreviewPlugin, tableField] : sourceTheme
}
