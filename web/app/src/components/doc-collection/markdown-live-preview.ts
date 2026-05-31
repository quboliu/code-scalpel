import {
    bracketMatching,
    defaultHighlightStyle,
    syntaxHighlighting,
    syntaxTree,
} from '@codemirror/language'
import type { Extension, Range } from '@codemirror/state'
import {
    Decoration,
    type DecorationSet,
    EditorView,
    ViewPlugin,
    type ViewUpdate,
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

function buildLivePreviewDecorations(view: EditorView): DecorationSet {
    const { state } = view
    const ranges: Array<Range<Decoration>> = []

    for (const viewport of view.visibleRanges) {
        syntaxTree(state).iterate({
            from: viewport.from,
            to: viewport.to,
            enter(ref) {
                const level = headingLevel(ref.name)
                if (level) {
                    const line = state.doc.lineAt(ref.from)
                    if (lineTouchesSelection(state, line.from, line.to)) return false
                    ranges.push(headingLines[level]!.range(line.from))
                    hideAtxHeadingMarkup(ranges, state, line.from, line.to)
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
})

const sourceTheme = EditorView.theme({
    '.cm-content': {
        fontFamily: '"Maple Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '14px',
        lineHeight: '1.7',
    },
})

const liveTheme = EditorView.theme({
    // C1 书感正文 token（S-7b）：舒适字号/行高/字色，配 DocCanvas 的 max-w-3xl 限定行宽
    '.cm-content': {
        fontFamily:
            '"Inter", ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Segoe UI", sans-serif',
        fontSize: '16px',
        lineHeight: '1.8',
        color: '#1f2328',
        letterSpacing: '0.005em',
    },
    // 段落留白：行与行（块）之间更舒展
    '.cm-line': { paddingTop: '1px', paddingBottom: '1px' },
    '.cm-md-h1': { fontSize: '1.9em', fontWeight: '750', lineHeight: '1.3', padding: '0.5em 0 0.1em' },
    '.cm-md-h2': { fontSize: '1.5em', fontWeight: '720', lineHeight: '1.35', padding: '0.5em 0 0.1em' },
    '.cm-md-h3': { fontSize: '1.27em', fontWeight: '700', padding: '0.4em 0 0.05em' },
    '.cm-md-h4, .cm-md-h5, .cm-md-h6': { fontSize: '1.08em', fontWeight: '700', padding: '0.3em 0 0' },
    '.cm-md-strong': { fontWeight: '750' },
    '.cm-md-em': { fontStyle: 'italic' },
    '.cm-md-code': {
        borderRadius: '4px',
        backgroundColor: '#f1f5f9',
        color: '#be123c',
        fontFamily: '"Maple Mono", ui-monospace, SFMono-Regular, monospace',
        fontSize: '0.92em',
        padding: '0.05em 0.32em',
    },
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
    return mode === 'live' ? [liveTheme, livePreviewPlugin] : sourceTheme
}
