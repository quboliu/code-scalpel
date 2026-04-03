'use client'

import React, { useCallback, useEffect, useRef } from 'react'
import dynamic from 'next/dynamic'
import type { CodeTheme } from './types'
import type { AnalysisEntity } from '@/lib/api'
import { extToLanguage, filenameToLanguage } from './constants'

const Editor = dynamic(() => import('@monaco-editor/react').then(mod => mod.default), {
    ssr: false,
    loading: () => (
        <div className="flex h-full items-center justify-center text-[13px] text-[var(--fb-text-muted)]">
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
    targetColumn: number | null
    minimapEnabled: boolean
    truncated?: boolean
    locale: string
    declarations?: AnalysisEntity[]
    onCursorChange?: (line: number, col: number) => void
    onGoToDefinition?: (file: string, line: number, column?: number) => void
    onFindReferences?: (entityId: string, entityName: string, entityKind: string) => void
}

export const MonacoViewer = React.memo(function MonacoViewer({
    content,
    fileName,
    extension,
    theme,
    targetLine,
    targetColumn,
    minimapEnabled,
    truncated,
    locale,
    declarations,
    onCursorChange,
    onGoToDefinition,
    onFindReferences,
}: MonacoViewerProps) {
    const editorRef = useRef<any>(null)
    const declarationsRef = useRef<AnalysisEntity[] | undefined>(declarations)
    declarationsRef.current = declarations

    const onGoToDefinitionRef = useRef(onGoToDefinition)
    onGoToDefinitionRef.current = onGoToDefinition
    const onFindReferencesRef = useRef(onFindReferences)
    onFindReferencesRef.current = onFindReferences

    const language = filenameToLanguage(fileName) || extToLanguage(extension)

    const handleMount = useCallback((editor: any, monaco: any) => {
        editorRef.current = editor

        // Scroll to target line (and column) if specified
        if (targetLine && targetLine > 0) {
            if (targetColumn && targetColumn > 0) {
                editor.revealPositionInCenter({ lineNumber: targetLine, column: targetColumn })
                editor.setPosition({ lineNumber: targetLine, column: targetColumn })
            } else {
                editor.revealLineInCenter(targetLine)
            }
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

        // Register "Go to Definition" context menu action
        editor.addAction({
            id: 'code-scalpel-go-to-definition',
            label: locale === 'zh' ? '转到定义' : 'Go to Definition',
            keybindings: [monaco.KeyCode.F12],
            contextMenuGroupId: 'navigation',
            contextMenuOrder: 1,
            run: (ed: any) => {
                const pos = ed.getPosition()
                if (!pos || !declarationsRef.current) return

                // Find the word at cursor
                const model = ed.getModel()
                if (!model) return
                const wordAtPos = model.getWordAtPosition(pos)
                if (!wordAtPos) return

                const word = wordAtPos.word
                const cursorLine = pos.lineNumber

                // Match against declarations: prefer exact line match, then name match
                const decls = declarationsRef.current
                let match = decls.find(d =>
                    d.name === word && d.start_line && d.start_line <= cursorLine && (d.end_line ? d.end_line >= cursorLine : true)
                )
                if (!match) {
                    match = decls.find(d => d.name === word)
                }
                if (match && match.file && match.start_line && onGoToDefinitionRef.current) {
                    onGoToDefinitionRef.current(match.file, match.start_line, match.start_column)
                }
            },
        })

        // Register "Find All References" context menu action (Shift+F12)
        editor.addAction({
            id: 'code-scalpel-find-all-references',
            label: locale === 'zh' ? '查找所有引用' : 'Find All References',
            keybindings: [monaco.KeyMod.Shift | monaco.KeyCode.F12],
            contextMenuGroupId: 'navigation',
            contextMenuOrder: 2,
            run: (ed: any) => {
                const pos = ed.getPosition()
                if (!pos || !declarationsRef.current) return
                const model = ed.getModel()
                if (!model) return
                const wordAtPos = model.getWordAtPosition(pos)
                if (!wordAtPos) return

                const word = wordAtPos.word
                const cursorLine = pos.lineNumber
                const decls = declarationsRef.current
                let match = decls.find(d =>
                    d.name === word && d.start_line && d.start_line <= cursorLine && (d.end_line ? d.end_line >= cursorLine : true)
                )
                if (!match) {
                    match = decls.find(d => d.name === word)
                }
                if (match && onFindReferencesRef.current) {
                    onFindReferencesRef.current(match.id, match.name, match.kind)
                }
            },
        })
    }, [targetLine, onCursorChange, locale])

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
                <div className="shrink-0 border-b border-[var(--fb-border)] bg-[var(--fb-bg-warning)] px-4 py-1.5 text-[11px] font-medium text-[var(--fb-text-warning)]">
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
                        gotoLocation: {
                            multiple: 'goto',
                        },
                    }}
                />
            </div>
        </div>
    )
})
