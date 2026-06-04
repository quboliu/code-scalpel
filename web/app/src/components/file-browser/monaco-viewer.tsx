'use client'

import React, { useCallback, useEffect, useMemo, useRef } from 'react'
import dynamic from 'next/dynamic'
import type { CodeTheme } from './types'
import type { AnalysisEntity, CatalogEntitiesResponse } from '@/lib/api'
import { resolveApiBase } from '@/lib/api'
import { extToLanguage, filenameToLanguage } from './constants'
import { getCodeFileBrowserThemeName, registerCodeFileBrowserThemes } from './monaco-theme'

const Editor = dynamic(() => import('@monaco-editor/react').then(mod => mod.default), {
    ssr: false,
    loading: () => (
        <div className="flex h-full items-center justify-center text-[13px] text-[var(--fb-text-muted)]">
            Loading editor...
        </div>
    ),
})

// Search for an entity globally via catalogEntities API
async function searchEntityGlobally(
    projectId: string,
    name: string,
    types: string[] = ['Function', 'Method', 'Type', 'Struct', 'Interface', 'Variable', 'Constant', 'Field'],
): Promise<{ id: string; name: string; kind: string; file: string; start_line: number; start_column?: number } | null> {
    const base = resolveApiBase()
    for (const type of types) {
        try {
            const params = new URLSearchParams({ type, search: name, page_size: '5' })
            // 用 Bearer token 而非 credentials:'include'——server CORS AllowCredentials=false，
            // credentials 模式会被浏览器拦成 "Failed to fetch"（见 docs/engineering/iron-rules.md §6.2）。
            const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null
            const res = await fetch(`${base}/projects/${projectId}/graph/catalog?${params}`, {
                headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            })
            if (!res.ok) continue
            const data: CatalogEntitiesResponse = await res.json()
            const exact = data.items?.find(i => i.name === name)
            if (exact && exact.file && exact.start_line) {
                return { id: exact.element_id, name: exact.name, kind: type, file: exact.file, start_line: exact.start_line }
            }
        } catch { /* ignore and try next type */ }
    }
    return null
}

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
    projectId?: string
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
    projectId,
    declarations,
    onCursorChange,
    onGoToDefinition,
    onFindReferences,
}: MonacoViewerProps) {
    const editorRef = useRef<any>(null)
    const targetDecorationsRef = useRef<string[]>([])
    const declarationsRef = useRef<AnalysisEntity[] | undefined>(declarations)
    declarationsRef.current = declarations
    const projectIdRef = useRef(projectId)
    projectIdRef.current = projectId

    const onGoToDefinitionRef = useRef(onGoToDefinition)
    onGoToDefinitionRef.current = onGoToDefinition
    const onFindReferencesRef = useRef(onFindReferences)
    onFindReferencesRef.current = onFindReferences

    const language = filenameToLanguage(fileName) || extToLanguage(extension)
    const lineCount = useMemo(() => content.split(/\r\n|\r|\n/).length, [content])
    const showMinimap = minimapEnabled && lineCount > 30

    const handleBeforeMount = useCallback((monaco: any) => {
        registerCodeFileBrowserThemes(monaco)
    }, [])

    const applyTargetLineDecoration = useCallback((editor: any) => {
        if (!editor) return
        if (!targetLine || targetLine < 1) {
            targetDecorationsRef.current = editor.deltaDecorations(targetDecorationsRef.current, [])
            return
        }

        const column = targetColumn && targetColumn > 0 ? targetColumn : 1
        const position = { lineNumber: targetLine, column }
        editor.setPosition(position)
        editor.revealLineInCenter(targetLine, 1)
        const topForLine = editor.getTopForLineNumber?.(targetLine)
        const layoutHeight = editor.getLayoutInfo?.()?.height ?? 0
        if (typeof topForLine === 'number' && layoutHeight > 0) {
            editor.setScrollTop(Math.max(0, topForLine - layoutHeight / 2))
        }
        onCursorChange?.(targetLine, column)
        targetDecorationsRef.current = editor.deltaDecorations(targetDecorationsRef.current, [{
            range: { startLineNumber: targetLine, startColumn: 1, endLineNumber: targetLine, endColumn: 1 },
            options: {
                isWholeLine: true,
                className: 'highlighted-line',
                glyphMarginClassName: 'highlighted-glyph',
                linesDecorationsClassName: 'highlighted-glyph',
            },
        }])
    }, [onCursorChange, targetColumn, targetLine])

    const handleMount = useCallback((editor: any, monaco: any) => {
        editorRef.current = editor

        applyTargetLineDecoration(editor)
        requestAnimationFrame(() => applyTargetLineDecoration(editor))
        window.setTimeout(() => applyTargetLineDecoration(editor), 150)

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
            run: async (ed: any) => {
                const pos = ed.getPosition()
                if (!pos) return

                const model = ed.getModel()
                if (!model) return
                const wordAtPos = model.getWordAtPosition(pos)
                if (!wordAtPos) return

                const word = wordAtPos.word
                const cursorLine = pos.lineNumber

                // 1. Try local declarations first
                const decls = declarationsRef.current
                if (decls) {
                    let match = decls.find(d =>
                        d.name === word && d.start_line && d.start_line <= cursorLine && (d.end_line ? d.end_line >= cursorLine : true)
                    )
                    if (!match) {
                        match = decls.find(d => d.name === word)
                    }
                    if (match && match.file && match.start_line && onGoToDefinitionRef.current) {
                        onGoToDefinitionRef.current(match.file, match.start_line, match.start_column)
                        return
                    }
                }

                // 2. Fall back to global search via catalogEntities API
                if (projectIdRef.current && onGoToDefinitionRef.current) {
                    const found = await searchEntityGlobally(projectIdRef.current, word)
                    if (found) {
                        onGoToDefinitionRef.current(found.file, found.start_line, found.start_column)
                    }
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
            run: async (ed: any) => {
                const pos = ed.getPosition()
                if (!pos) return
                const model = ed.getModel()
                if (!model) return
                const wordAtPos = model.getWordAtPosition(pos)
                if (!wordAtPos) return

                const word = wordAtPos.word
                const cursorLine = pos.lineNumber

                // 1. Try local declarations first
                const decls = declarationsRef.current
                if (decls) {
                    let match = decls.find(d =>
                        d.name === word && d.start_line && d.start_line <= cursorLine && (d.end_line ? d.end_line >= cursorLine : true)
                    )
                    if (!match) {
                        match = decls.find(d => d.name === word)
                    }
                    if (match && onFindReferencesRef.current) {
                        onFindReferencesRef.current(match.id, match.name, match.kind)
                        return
                    }
                }

                // 2. Fall back to global search
                if (projectIdRef.current && onFindReferencesRef.current) {
                    const found = await searchEntityGlobally(projectIdRef.current, word)
                    if (found) {
                        onFindReferencesRef.current(found.id, found.name, found.kind)
                    }
                }
            },
        })
    }, [applyTargetLineDecoration, onCursorChange, locale])

    // Update decorations when targetLine changes
    useEffect(() => {
        const editor = editorRef.current
        if (!editor) return
        applyTargetLineDecoration(editor)
        requestAnimationFrame(() => applyTargetLineDecoration(editor))
        const id = window.setTimeout(() => applyTargetLineDecoration(editor), 150)
        return () => window.clearTimeout(id)
    }, [applyTargetLineDecoration, content])

    return (
        <div className="flex h-full flex-col">
            {truncated && (
                <div className="shrink-0 border-b border-[var(--fb-border)] bg-[var(--fb-bg-warning)] px-4 py-1.5 text-[11px] font-medium text-[var(--fb-text-warning)]">
                    {locale === 'zh'
                        ? '该文件已在服务端截断以保持浏览器流畅。'
                        : 'This file was truncated on the server to keep the browser responsive.'}
                </div>
            )}
            <div className="code-file-browser-monaco min-h-0 flex-1">
                <Editor
                    value={content}
                    language={language}
                    theme={getCodeFileBrowserThemeName(theme)}
                    beforeMount={handleBeforeMount}
                    onMount={handleMount}
                    options={{
                        readOnly: true,
                        minimap: {
                            enabled: showMinimap,
                            renderCharacters: false,
                            showSlider: 'mouseover',
                            maxColumn: 80,
                        },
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
                            useShadows: false,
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
