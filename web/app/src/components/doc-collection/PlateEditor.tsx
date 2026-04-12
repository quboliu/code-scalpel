'use client'

import { useEffect, useRef } from 'react'
import { Plate, PlateContent, usePlateEditor } from '@udecode/plate-core/react'
import { BasicElementsPlugin } from '@udecode/plate-basic-elements/react'
import { BasicMarksPlugin } from '@udecode/plate-basic-marks/react'
import type { Value } from '@udecode/slate'

export interface PlateDocEditorProps {
    documentId: string
    initialValue?: Value
    onSave: (value: Value, markdown: string) => Promise<void>
    saveDelayMs?: number
    readOnly?: boolean
}

const DEFAULT_VALUE: Value = [
    { type: 'p', children: [{ text: '' }] },
]

/**
 * Minimum-viable Plate editor for P0:
 * - Basic elements (headings, paragraphs, blockquote, code block, hr)
 * - Basic marks (bold, italic, underline, code)
 * - Debounced autosave via onChange
 *
 * Wrapped at page level with dynamic({ ssr: false }) to avoid SSR issues.
 */
export function PlateDocEditor({
    documentId,
    initialValue,
    onSave,
    saveDelayMs = 1500,
    readOnly = false,
}: PlateDocEditorProps) {
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const pendingValueRef = useRef<Value | null>(null)
    const initializedRef = useRef(false)

    const editor = usePlateEditor({
        id: documentId,
        plugins: [BasicElementsPlugin, BasicMarksPlugin],
        value: initialValue && initialValue.length > 0 ? initialValue : DEFAULT_VALUE,
    })

    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current)
        }
    }, [])

    const handleChange = ({ value }: { value: Value }) => {
        // Skip very first emit after mount to avoid saving on load
        if (!initializedRef.current) {
            initializedRef.current = true
            return
        }
        pendingValueRef.current = value
        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(async () => {
            const v = pendingValueRef.current
            if (!v) return
            // Derive lightweight markdown by flattening text (real markdown can be added later)
            const markdown = valueToPlainText(v)
            try {
                await onSave(v, markdown)
            } catch (err) {
                console.warn('[PlateDocEditor] save failed:', err)
            }
        }, saveDelayMs)
    }

    return (
        <Plate editor={editor} onChange={handleChange} readOnly={readOnly}>
            <PlateContent
                className="plate-editor min-h-[500px] w-full rounded-lg border border-border bg-background px-6 py-4 text-[15px] leading-7 outline-none focus:ring-1 focus:ring-ring/40"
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
