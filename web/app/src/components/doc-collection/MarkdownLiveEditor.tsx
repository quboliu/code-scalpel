'use client'

import { useEffect, useRef } from 'react'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { Annotation, Compartment, EditorState, Transaction } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import {
    type DocViewMode,
    modeExtension,
    sharedEditorExtensions,
} from './markdown-live-preview'

export interface MarkdownLiveEditorProps {
    value: string
    onChange: (value: string) => void
    mode: DocViewMode
    readOnly?: boolean
    className?: string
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
}: MarkdownLiveEditorProps) {
    const hostRef = useRef<HTMLDivElement | null>(null)
    const viewRef = useRef<EditorView | null>(null)
    const modeCompartment = useRef(new Compartment())
    const editableCompartment = useRef(new Compartment())
    const onChangeRef = useRef(onChange)

    useEffect(() => {
        onChangeRef.current = onChange
    }, [onChange])

    // 只创建一次
    useEffect(() => {
        if (!hostRef.current || viewRef.current) return

        const state = EditorState.create({
            doc: value,
            extensions: [
                history(),
                markdown({ base: markdownLanguage }),
                sharedEditorExtensions,
                keymap.of([...defaultKeymap, ...historyKeymap]),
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
            className={
                className ?? 'h-full min-h-[320px] w-full overflow-hidden rounded-lg border border-black/[0.08]'
            }
        />
    )
}

export default MarkdownLiveEditor
