'use client'

import { useEffect, useRef } from 'react'
import Editor, { type OnMount } from '@monaco-editor/react'
import {
    MARKDOWN_SOURCE_FONT_SIZE,
    MARKDOWN_SOURCE_LINE_HEIGHT,
    MARKDOWN_TEXT_FONT,
    markdownEditorSurfaceClassName,
} from './markdown-surface'

export interface MarkdownSourceEditorProps {
    documentId: string
    initialValue: string
    onSave: (markdown: string) => Promise<void>
    onChange?: (markdown: string) => void
    saveDelayMs?: number
    readOnly?: boolean
    height?: string
}

/**
 * Monaco-based markdown source editor.
 *
 * - Language: `markdown` (built-in syntax highlighting for headings, bold,
 *   italic, code, lists, tables, links, blockquotes, fenced blocks).
 * - Source-of-truth is the raw markdown string. No Plate JSON, no WYSIWYG —
 *   you see the literal `#`, `**`, `` ` ``, `-` etc. just like a code editor.
 * - Debounced autosave on content change.
 * - Wrapped at the page level with dynamic({ ssr: false }).
 */
export function MarkdownSourceEditor({
    documentId,
    initialValue,
    onSave,
    onChange,
    saveDelayMs = 1500,
    readOnly = false,
    height = '70vh',
}: MarkdownSourceEditorProps) {
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const pendingRef = useRef<string | null>(null)
    const initializedRef = useRef(false)

    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current)
        }
    }, [])

    const handleMount: OnMount = (editor, monaco) => {
        // Force the markdown tokenizer (Monaco ships it by default).
        monaco.editor.setModelLanguage(editor.getModel()!, 'markdown')
        // Soft wrap so long lines don't horizontally scroll
        editor.updateOptions({
            wordWrap: 'on',
            lineNumbers: 'on',
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            fontSize: MARKDOWN_SOURCE_FONT_SIZE,
            lineHeight: MARKDOWN_SOURCE_LINE_HEIGHT,
            fontWeight: '400',
            renderLineHighlight: 'line',
            padding: { top: 16, bottom: 16 },
            fontFamily: MARKDOWN_TEXT_FONT,
        })
    }

    const handleChange = (next: string | undefined) => {
        const value = next ?? ''
        // Skip the very first emit caused by setting initial value.
        if (!initializedRef.current) {
            initializedRef.current = true
            return
        }
        onChange?.(value)
        pendingRef.current = value
        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(async () => {
            const v = pendingRef.current
            if (v === null) return
            try {
                await onSave(v)
            } catch (err) {
                console.warn('[MarkdownSourceEditor] save failed:', err)
            }
        }, saveDelayMs)
    }

    return (
        <div className={markdownEditorSurfaceClassName('overflow-hidden rounded-lg border border-border bg-background')}>
            <Editor
                key={documentId}
                height={height}
                language="markdown"
                theme="vs"
                value={initialValue}
                onMount={handleMount}
                onChange={handleChange}
                options={{ readOnly }}
            />
        </div>
    )
}
