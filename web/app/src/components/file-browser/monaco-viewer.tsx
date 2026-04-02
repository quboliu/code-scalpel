'use client'

import React, { useCallback, useEffect, useRef } from 'react'
import dynamic from 'next/dynamic'
import type { CodeTheme } from './types'
import { extToLanguage, filenameToLanguage } from './constants'

const Editor = dynamic(() => import('@monaco-editor/react').then(mod => mod.default), {
    ssr: false,
    loading: () => (
        <div className="flex h-full items-center justify-center text-[13px] text-[#858585]">
            Loading editor...
        </div>
    ),
})

interface MonacoViewerProps {
    content: string
    fileName: string
    extension: string
    theme: CodeTheme
    targetLine: number | null
    minimapEnabled: boolean
    truncated?: boolean
    locale: string
    onCursorChange?: (line: number, col: number) => void
}

export const MonacoViewer = React.memo(function MonacoViewer({
    content,
    fileName,
    extension,
    theme,
    targetLine,
    minimapEnabled,
    truncated,
    locale,
    onCursorChange,
}: MonacoViewerProps) {
    const editorRef = useRef<any>(null)

    const language = filenameToLanguage(fileName) || extToLanguage(extension)

    const handleMount = useCallback((editor: any) => {
        editorRef.current = editor

        // Scroll to target line if specified
        if (targetLine && targetLine > 0) {
            editor.revealLineInCenter(targetLine)
            editor.deltaDecorations([], [{
                range: { startLineNumber: targetLine, startColumn: 1, endLineNumber: targetLine, endColumn: 1 },
                options: {
                    isWholeLine: true,
                    className: 'highlighted-line',
                    glyphMarginClassName: 'highlighted-glyph',
                },
            }])
        }

        // Listen for cursor position changes
        editor.onDidChangeCursorPosition((e: any) => {
            onCursorChange?.(e.position.lineNumber, e.position.column)
        })
    }, [targetLine, onCursorChange])

    // Update decorations when targetLine changes
    useEffect(() => {
        const editor = editorRef.current
        if (!editor || !targetLine || targetLine < 1) return
        editor.revealLineInCenter(targetLine)
        const decorations = editor.deltaDecorations([], [{
            range: { startLineNumber: targetLine, startColumn: 1, endLineNumber: targetLine, endColumn: 1 },
            options: {
                isWholeLine: true,
                className: 'highlighted-line',
            },
        }])
        return () => {
            try { editor.deltaDecorations(decorations, []) } catch (_) {}
        }
    }, [targetLine])

    return (
        <div className="flex h-full flex-col">
            {truncated && (
                <div className="shrink-0 border-b border-[#3c3c3c] bg-[#352a05] px-4 py-1.5 text-[11px] font-medium text-[#cca700]">
                    {locale === 'zh'
                        ? '该文件已在服务端截断以保持浏览器流畅。'
                        : 'This file was truncated on the server to keep the browser responsive.'}
                </div>
            )}
            <div className="min-h-0 flex-1">
                <Editor
                    value={content}
                    language={language}
                    theme={theme === 'dark' ? 'vs-dark' : 'light'}
                    onMount={handleMount}
                    options={{
                        readOnly: true,
                        minimap: { enabled: minimapEnabled },
                        fontSize: 13,
                        lineHeight: 20,
                        fontFamily: "'Maple Mono', 'Cascadia Code', 'Fira Code', Menlo, Monaco, 'Courier New', monospace",
                        fontLigatures: true,
                        scrollBeyondLastLine: false,
                        renderLineHighlight: 'all',
                        smoothScrolling: true,
                        cursorBlinking: 'smooth',
                        cursorSmoothCaretAnimation: 'on',
                        bracketPairColorization: { enabled: true },
                        guides: {
                            bracketPairs: true,
                            indentation: true,
                        },
                        folding: true,
                        foldingStrategy: 'auto',
                        showFoldingControls: 'mouseover',
                        wordWrap: 'off',
                        automaticLayout: true,
                        padding: { top: 8 },
                        overviewRulerLanes: 3,
                        scrollbar: {
                            verticalScrollbarSize: 10,
                            horizontalScrollbarSize: 10,
                        },
                        contextmenu: true,
                        links: true,
                        renderWhitespace: 'selection',
                        domReadOnly: true,
                    }}
                />
            </div>
        </div>
    )
})
