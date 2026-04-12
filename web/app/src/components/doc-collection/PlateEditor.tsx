'use client'

import { useEffect, useMemo, useRef } from 'react'
import { Plate, PlateContent, createPlateEditor, usePlateEditor } from '@udecode/plate-core/react'
import { BasicElementsPlugin } from '@udecode/plate-basic-elements/react'
import { BasicMarksPlugin, BoldPlugin, CodePlugin, ItalicPlugin, UnderlinePlugin } from '@udecode/plate-basic-marks/react'
import { BulletedListPlugin, ListItemPlugin, ListPlugin, NumberedListPlugin } from '@udecode/plate-list/react'
import { AutoformatPlugin } from '@udecode/plate-autoformat/react'
import type { AutoformatRule } from '@udecode/plate-autoformat'
import { MarkdownPlugin, deserializeMd } from '@udecode/plate-markdown'
import type { Value } from '@udecode/slate'

export interface PlateDocEditorProps {
    documentId: string
    initialValue?: Value
    /** Optional raw markdown — used to lazy-upgrade legacy single-paragraph content. */
    markdown?: string
    onSave: (value: Value, markdown: string) => Promise<void>
    saveDelayMs?: number
    readOnly?: boolean
}

const DEFAULT_VALUE: Value = [
    { type: 'p', children: [{ text: '' }] },
]

/**
 * Autoformat rules — markdown shortcuts that fire while typing.
 * Each rule rewrites a syntactic prefix/wrap into a structured Plate node.
 */
const autoformatRules: AutoformatRule[] = [
    // Headings
    { mode: 'block', type: 'h1', match: '# ' },
    { mode: 'block', type: 'h2', match: '## ' },
    { mode: 'block', type: 'h3', match: '### ' },
    { mode: 'block', type: 'h4', match: '#### ' },
    { mode: 'block', type: 'h5', match: '##### ' },
    { mode: 'block', type: 'h6', match: '###### ' },
    // Blockquote
    { mode: 'block', type: 'blockquote', match: '> ' },
    // Code block (fenced)
    { mode: 'block', type: 'code_block', match: '```' },
    // Horizontal rule
    { mode: 'block', type: 'hr', match: ['---', '***', '___'], format: (editor) => editor.tf.insertNodes({ type: 'hr', children: [{ text: '' }] }) },
    // Bulleted list
    { mode: 'block', type: 'li', match: ['- ', '* ', '+ '], preFormat: (editor) => editor.tf.toggleBlock?.('ul') },
    // Numbered list
    { mode: 'block', type: 'li', match: ['1. ', '1) '], preFormat: (editor) => editor.tf.toggleBlock?.('ol') },
    // Marks (inline)
    { mode: 'mark', type: 'bold', match: '**' },
    { mode: 'mark', type: 'bold', match: '__' },
    { mode: 'mark', type: 'italic', match: '*' },
    { mode: 'mark', type: 'italic', match: '_' },
    { mode: 'mark', type: 'code', match: '`' },
    // strikethrough — only if mark exists; safe-cast type
    { mode: 'mark', type: 'strikethrough', match: '~~' },
]

const PLUGINS = [
    // Marks
    BoldPlugin,
    ItalicPlugin,
    UnderlinePlugin,
    CodePlugin,
    BasicMarksPlugin,
    // Block elements
    BasicElementsPlugin,
    // Lists (markdown -)
    ListPlugin,
    BulletedListPlugin,
    NumberedListPlugin,
    ListItemPlugin,
    // Markdown serialization + autoformat
    MarkdownPlugin,
    AutoformatPlugin.configure({
        options: {
            enableUndoOnDelete: true,
            rules: autoformatRules,
        },
    }),
]

/**
 * Detect content that was migrated from a flat markdown string and never
 * properly parsed: a single paragraph node whose text contains markdown
 * syntax (newlines + heading markers / list bullets / pipes).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function looksLikeUnparsedMarkdown(value: any): boolean {
    if (!Array.isArray(value) || value.length !== 1) return false
    const node = value[0]
    if (!node || node.type !== 'p' || !Array.isArray(node.children)) return false
    const text = node.children?.[0]?.text
    if (typeof text !== 'string' || text.length < 40) return false
    // Heading marker, fenced code, table pipes, or 3+ newlines = clearly markdown
    return /(\n#+\s)|(\n```)|(\n\|.+\|)|(\n[-*+]\s)/.test(text) || text.split('\n').length > 6
}

function buildInitialValue(initialValue: Value | undefined, markdown: string | undefined): Value {
    // Highest priority: if initialValue exists and is already structured, use it
    if (initialValue && initialValue.length > 0 && !looksLikeUnparsedMarkdown(initialValue)) {
        return initialValue
    }
    // Lazy upgrade: if we have markdown, parse it through Plate's markdown deserializer
    if (markdown && markdown.trim().length > 0) {
        try {
            const tempEditor = createPlateEditor({ plugins: PLUGINS })
            const parsed = deserializeMd(tempEditor, markdown) as Value
            if (Array.isArray(parsed) && parsed.length > 0) return parsed
        } catch (err) {
            console.warn('[PlateDocEditor] markdown deserialize failed:', err)
        }
    }
    // Fallback: original initialValue (even if it's the unparsed paragraph) or default
    if (initialValue && initialValue.length > 0) return initialValue
    return DEFAULT_VALUE
}

/**
 * Plate editor with lazy markdown→Plate JSON upgrade.
 * - Basic elements (headings, paragraphs, blockquote, code block, hr)
 * - Basic marks (bold, italic, underline, code)
 * - On first load, if initial content looks like unparsed markdown (single
 *   paragraph wrapping a long string with heading markers), parses through
 *   plate-markdown and persists the upgraded structure on next autosave.
 *
 * Wrapped at page level with dynamic({ ssr: false }).
 */
export function PlateDocEditor({
    documentId,
    initialValue,
    markdown,
    onSave,
    saveDelayMs = 1500,
    readOnly = false,
}: PlateDocEditorProps) {
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const pendingValueRef = useRef<Value | null>(null)
    const initializedRef = useRef(false)
    const upgradedRef = useRef(false)

    const value = useMemo(
        () => buildInitialValue(initialValue, markdown),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [documentId]
    )

    // If we upgraded from markdown, mark so we save once on first edit (or immediately if no edit happens)
    const wasUpgraded = useMemo(
        () => looksLikeUnparsedMarkdown(initialValue) && markdown && markdown.trim().length > 0,
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [documentId]
    )

    const editor = usePlateEditor({
        id: documentId,
        plugins: PLUGINS,
        value,
    })

    // Persist upgraded structure shortly after mount so future loads skip the conversion.
    useEffect(() => {
        if (!wasUpgraded || upgradedRef.current) return
        upgradedRef.current = true
        const handle = setTimeout(() => {
            onSave(value, markdown || '').catch((err) => {
                console.warn('[PlateDocEditor] persist upgraded structure failed:', err)
            })
        }, 500)
        return () => clearTimeout(handle)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [documentId])

    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current)
        }
    }, [])

    const handleChange = ({ value: next }: { value: Value }) => {
        if (!initializedRef.current) {
            initializedRef.current = true
            return
        }
        pendingValueRef.current = next
        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(async () => {
            const v = pendingValueRef.current
            if (!v) return
            const md = valueToPlainText(v)
            try {
                await onSave(v, md)
            } catch (err) {
                console.warn('[PlateDocEditor] save failed:', err)
            }
        }, saveDelayMs)
    }

    return (
        <Plate editor={editor} onChange={handleChange} readOnly={readOnly}>
            <PlateContent
                className="plate-editor min-h-[500px] w-full rounded-lg border border-border bg-background px-6 py-4 text-[15px] leading-7 outline-none focus:ring-1 focus:ring-ring/40 [&_h1]:mt-4 [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mt-3 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:my-2 [&_blockquote]:border-l-4 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_pre]:my-3 [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-[13px] [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[13px]"
                placeholder="开始编写..."
                spellCheck={false}
            />
        </Plate>
    )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function valueToPlainText(value: any[]): string {
    const lines: string[] = []
    const walk = (nodes: any[]) => {
        for (const node of nodes) {
            if (typeof node.text === 'string') {
                if (lines.length === 0) lines.push('')
                lines[lines.length - 1] += node.text
            } else if (Array.isArray(node.children)) {
                lines.push('')
                walk(node.children)
            }
        }
    }
    walk(value)
    return lines.filter(Boolean).join('\n\n')
}
