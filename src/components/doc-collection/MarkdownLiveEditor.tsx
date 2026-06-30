'use client'

import { useEffect, useRef } from 'react'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { Annotation, Compartment, EditorState, StateField, Transaction } from '@codemirror/state'
import { EditorView, keymap, showTooltip, type Tooltip } from '@codemirror/view'
import {
    type DocViewMode,
    modeExtension,
    sharedEditorExtensions,
} from './markdown-live-preview'
import { markdownEditorSurfaceClassName } from './markdown-surface'

export interface MarkdownLiveEditorProps {
    value: string
    onChange: (value: string) => void
    mode: DocViewMode
    readOnly?: boolean
    className?: string
    /** F2：选中文本 + Cmd/Ctrl+L 或浮动按钮 → 把选区（含前后文锚点）加入 AI 对话。 */
    onAddToChat?: (selection: { text: string; prefix: string; suffix: string }) => void
    /** F2 浮动按钮文案（i18n，由上层传入）。 */
    addToChatLabel?: string
}

const externalUpdate = Annotation.define<boolean>()

/**
 * CM6 markdown 编辑器（spike S-1），手动管理 EditorView：
 *   - 单实例，模式切换走 Compartment.reconfigure，不销毁实例（保 undo/selection/scroll）。
 *   - 外部 value 同步用 externalUpdate annotation + addToHistory(false)，不回环、不污染历史。
 * 需 Next.js `dynamic(() => import(...), { ssr: false })` 包裹（CM6 触碰 DOM）。
 */
export function MarkdownLiveEditor({
    value,
    onChange,
    mode,
    readOnly = false,
    className,
    onAddToChat,
    addToChatLabel,
}: MarkdownLiveEditorProps) {
    const hostRef = useRef<HTMLDivElement | null>(null)
    const viewRef = useRef<EditorView | null>(null)
    const modeCompartment = useRef(new Compartment())
    const editableCompartment = useRef(new Compartment())
    const onChangeRef = useRef(onChange)
    const onAddToChatRef = useRef(onAddToChat)
    const addToChatLabelRef = useRef(addToChatLabel)

    useEffect(() => {
        onChangeRef.current = onChange
    }, [onChange])
    useEffect(() => {
        onAddToChatRef.current = onAddToChat
    }, [onAddToChat])
    useEffect(() => {
        addToChatLabelRef.current = addToChatLabel
    }, [addToChatLabel])

    // 只创建一次
    useEffect(() => {
        if (!hostRef.current || viewRef.current) return

        // F2：选中文本 → 加入 AI 对话（Cmd/Ctrl+L 或选区浮动按钮）
        const addSelectionToChat = (view: EditorView): boolean => {
            const sel = view.state.selection.main
            if (sel.empty) return false
            // 把选区首尾的空白/换行 trim 掉，锚点只针对实际文字（随手拖选跨空行也稳，
            // 不会把段间空行卷进选区导致结构合并）
            const raw = view.state.sliceDoc(sel.from, sel.to)
            const from = sel.from + (raw.length - raw.trimStart().length)
            const to = sel.to - (raw.length - raw.trimEnd().length)
            if (from >= to) return false // 选区全是空白
            const docLen = view.state.doc.length
            onAddToChatRef.current?.({
                text: view.state.sliceDoc(from, to),
                prefix: view.state.sliceDoc(Math.max(0, from - 48), from),
                suffix: view.state.sliceDoc(to, Math.min(docLen, to + 48)),
            })
            return true
        }
        const addToChatTooltip = StateField.define<Tooltip | null>({
            create: () => null,
            update(_value, tr) {
                const sel = tr.state.selection.main
                if (sel.empty) return null
                return {
                    pos: sel.to,
                    above: false,
                    strictSide: false,
                    arrow: false,
                    create: (view) => {
                        const dom = document.createElement('button')
                        dom.className = 'cm-add-to-chat-btn'
                        dom.textContent = addToChatLabelRef.current || '＋ Add to chat ⌘L'
                        dom.addEventListener('mousedown', (e) => {
                            e.preventDefault()
                            addSelectionToChat(view)
                        })
                        return { dom }
                    },
                }
            },
            provide: (f) => showTooltip.from(f),
        })

        const state = EditorState.create({
            doc: value,
            extensions: [
                history(),
                markdown({ base: markdownLanguage }),
                sharedEditorExtensions,
                keymap.of([
                    { key: 'Mod-l', run: addSelectionToChat, preventDefault: true },
                    ...defaultKeymap,
                    ...historyKeymap,
                ]),
                addToChatTooltip,
                EditorView.updateListener.of((update) => {
                    if (!update.docChanged) return
                    const isExternal = update.transactions.some((t) => t.annotation(externalUpdate))
                    if (!isExternal) onChangeRef.current(update.state.doc.toString())
                }),
                modeCompartment.current.of(modeExtension(mode)),
                editableCompartment.current.of(EditorView.editable.of(!readOnly)),
            ],
        })
        const view = new EditorView({ state, parent: hostRef.current })
        viewRef.current = view
        return () => {
            view.destroy()
            viewRef.current = null
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // 外部 value 变化 → 同步进 doc（非用户输入）
    useEffect(() => {
        const view = viewRef.current
        if (!view) return
        if (view.state.doc.toString() === value) return
        view.dispatch({
            changes: { from: 0, to: view.state.doc.length, insert: value },
            annotations: [externalUpdate.of(true), Transaction.addToHistory.of(false)],
        })
    }, [value])

    // 模式切换 → reconfigure compartment（不重建实例）
    useEffect(() => {
        viewRef.current?.dispatch({
            effects: modeCompartment.current.reconfigure(modeExtension(mode)),
        })
    }, [mode])

    // readOnly 切换
    useEffect(() => {
        viewRef.current?.dispatch({
            effects: editableCompartment.current.reconfigure(EditorView.editable.of(!readOnly)),
        })
    }, [readOnly])

    return (
        <div
            ref={hostRef}
            className={markdownEditorSurfaceClassName(
                className ?? 'h-full min-h-[320px] w-full overflow-hidden rounded-lg border border-black/[0.08]',
            )}
        />
    )
}

export default MarkdownLiveEditor
