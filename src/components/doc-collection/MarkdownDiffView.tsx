'use client'

import { useEffect, useRef } from 'react'
import { unifiedMergeView } from '@codemirror/merge'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { sharedEditorExtensions } from './markdown-live-preview'
import { markdownEditorSurfaceClassName } from './markdown-surface'

/**
 * 行内 diff 评审视图（S-5）。
 *
 * 用 @codemirror/merge 的 unifiedMergeView 把「当前文档」与「提案结果」的差异
 * 以文档内行内红绿呈现（删除作 widget、新增高亮）。只读 + mergeControls:false——
 * 不暴露 per-chunk 接受/拒绝，采用整体「采纳/拒绝」（走后端 applyProposal，保
 * agent_suggestion 溯源与状态机；逐块采纳待后端 partial-apply，见 ADR-0008 修订）。
 */

export interface MarkdownDiffViewProps {
    /** 基线（当前文档 markdown）。 */
    original: string
    /** 提案结果 markdown（展示为"新内容"）。 */
    proposed: string
    className?: string
}

export function MarkdownDiffView({ original, proposed, className }: MarkdownDiffViewProps) {
    const hostRef = useRef<HTMLDivElement | null>(null)
    const viewRef = useRef<EditorView | null>(null)

    useEffect(() => {
        if (!hostRef.current) return
        const view = new EditorView({
            state: EditorState.create({
                doc: proposed,
                extensions: [
                    markdown({ base: markdownLanguage }),
                    sharedEditorExtensions,
                    EditorView.editable.of(false),
                    EditorState.readOnly.of(true),
                    unifiedMergeView({
                        original,
                        mergeControls: false, // 整体采纳模型：不暴露 per-chunk 控件
                        gutter: true,
                    }),
                ],
            }),
            parent: hostRef.current,
        })
        viewRef.current = view
        return () => {
            view.destroy()
            viewRef.current = null
        }
        // original/proposed 变化时整体重建（评审是一次性快照，无需增量）
    }, [original, proposed])

    return (
        <div
            ref={hostRef}
            className={markdownEditorSurfaceClassName(className ?? 'h-full w-full overflow-hidden')}
        />
    )
}

export default MarkdownDiffView
