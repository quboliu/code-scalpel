'use client'

import dynamic from 'next/dynamic'
import { registerDrawLanguages } from '../lib/monaco-languages'

let monacoEditorPromise: Promise<typeof import('@monaco-editor/react')> | null = null

function loadMonacoEditor() {
    if (!monacoEditorPromise) {
        monacoEditorPromise = import('@monaco-editor/react')
    }
    return monacoEditorPromise
}

export function preloadCodeEditor() {
    if (typeof window === 'undefined') return
    void loadMonacoEditor()
}

const MonacoEditor = dynamic(() => loadMonacoEditor().then((m) => m.default), {
    ssr: false,
    loading: () => (
        <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            加载 Monaco…
        </div>
    ),
})

export function CodeEditorPanel({
    value,
    language,
    onChange,
}: {
    value: string
    language: string
    onChange: (next: string) => void
}) {
    return (
        <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-border px-3 py-1.5 text-xs text-muted-foreground">
                <span>源码 (Source of Truth)</span>
                <span className="font-mono">{language}</span>
            </div>
            <div className="flex-1 min-h-0">
                <MonacoEditor
                    value={value}
                    language={language}
                    onChange={(v) => onChange(v ?? '')}
                    theme="vs"
                    beforeMount={(monaco) => registerDrawLanguages(monaco)}
                    options={{
                        fontSize: 13,
                        minimap: { enabled: false },
                        scrollBeyondLastLine: false,
                        wordWrap: 'on',
                        tabSize: 2,
                        automaticLayout: true,
                    }}
                />
            </div>
        </div>
    )
}
