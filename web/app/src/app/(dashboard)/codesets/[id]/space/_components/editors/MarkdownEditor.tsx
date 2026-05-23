'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef } from 'react'
import { Plate, PlateContent } from '@udecode/plate-core/react'

import { MarkdownView } from '@/components/doc-collection/MarkdownView'

import {
    createSpacePlateEditor,
    parseMarkdownToValue,
    valueToMarkdown,
} from '../../_lib/markdown'

const MonacoEditor = dynamic(() => import('@monaco-editor/react').then((m) => m.default), { ssr: false })

const MONACO_OPTIONS = {
    fontSize: 13,
    minimap: {
        enabled: false,
    },
    scrollBeyondLastLine: false,
    wordWrap: 'on',
    tabSize: 2,
    automaticLayout: true,
} as const

interface Props {
    projectId: string
    path: string
    content: string
    draft: string
    setDraft: (next: string) => void
    mode: 'split' | 'live' | 'read'
    readOnly?: boolean
}

export function MarkdownEditor({ content, draft, setDraft, mode, readOnly }: Props) {
    const editor = useRef(createSpacePlateEditor()).current
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

    useEffect(() => {
        editor.children = parseMarkdownToValue(editor, content)
    }, [editor, content])

    useEffect(() => {
        return () => {
            if (timerRef.current) {
                clearTimeout(timerRef.current)
            }
        }
    }, [])

    if (mode === 'read') {
        return (
            <div className="h-full overflow-auto bg-background">
                <div className="mx-auto max-w-3xl">
                    <MarkdownView markdown={content} theme="things" headingAnchors className="prose px-6 py-4" />
                </div>
            </div>
        )
    }

    if (mode === 'live') {
        return (
            <div className="h-full overflow-hidden bg-background">
                <Plate
                    editor={editor}
                    onChange={({ value }) => {
                        if (timerRef.current) clearTimeout(timerRef.current)
                        timerRef.current = setTimeout(() => {
                            const md = valueToMarkdown(editor, value)
                            if (md !== draft) {
                                setDraft(md)
                            }
                        }, 800)
                    }}
                >
                    <PlateContent
                        placeholder="开始编写..."
                        className="plate-editor min-h-[480px] w-full px-6 py-4 outline-none"
                    />
                </Plate>
            </div>
        )
    }

    return (
        <div className="grid h-full min-h-0 grid-cols-2">
            <div className="border-r border-border">
                <MonacoEditor
                    language="markdown"
                    value={draft}
                    onChange={(next) => setDraft(next ?? '')}
                    options={{
                        ...MONACO_OPTIONS,
                        readOnly,
                    }}
                />
            </div>
            <div className="overflow-auto">
                <MarkdownView markdown={draft} theme="things" className="prose px-6 py-4" />
            </div>
        </div>
    )
}
