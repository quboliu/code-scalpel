'use client'

import dynamic from 'next/dynamic'

import { CsvGrid } from './CsvGrid'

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
    draft: string
    setDraft: (next: string) => void
    mode: 'text' | 'grid'
    readOnly?: boolean
}

export function CsvEditor({ draft, setDraft, mode, readOnly }: Props) {
    if (mode === 'text') {
        return (
            <div className="h-full">
                <MonacoEditor
                    language="plaintext"
                    value={draft}
                    onChange={(next) => setDraft(next ?? '')}
                    options={{
                        ...MONACO_OPTIONS,
                        readOnly,
                    }}
                />
            </div>
        )
    }
    return <CsvGrid draft={draft} setDraft={setDraft} readOnly={readOnly} />
}
