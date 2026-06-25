'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type { CodeTheme } from './types'
import type { AnalysisEntity, CatalogEntitiesResponse } from '@/lib/api'
import { resolveApiBase } from '@/lib/api'
import { extToLanguage, filenameToLanguage } from './constants'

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
    // editorReady：editor 异步 mount 完成后翻转，驱动 scroll-to-line 的 effect 重跑。
    // 区分「内容/行号已就绪但 editor 还没 mount」与「editor 已 ready」两种时序（task FE4）。
    const [editorReady, setEditorReady] = useState(false)
    const declarationsRef = useRef<AnalysisEntity[] | undefined>(declarations)
    declarationsRef.current = declarations
    const projectIdRef = useRef(projectId)
    projectIdRef.current = projectId

    const onGoToDefinitionRef = useRef(onGoToDefinition)
    onGoToDefinitionRef.current = onGoToDefinition
    const onFindReferencesRef = useRef(onFindReferences)
    onFindReferencesRef.current = onFindReferences

    const language = filenameToLanguage(fileName) || extToLanguage(extension)

    const handleMount = useCallback((editor: any, monaco: any) => {
        editorRef.current = editor
        // editor mount 完成 → 触发 scroll-to-line effect（实际滚动/高亮统一收敛到下方 effect，
        // 不在 mount 里直接滚，避免与后续 targetLine/content 变化时的滚动逻辑重复触发，task FE4）。
        setEditorReady(true)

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
    }, [onCursorChange, locale])

    // Scroll-to-line（task FE4）：唯一的滚动 + 高亮入口。
    // 依赖 [targetLine, targetColumn, content, editorReady]：
    //  - editorReady：editor 异步 mount 完成后才滚（避免 mount 前空滚）；
    //  - content：切到「同一行号但不同文件」时，content 变更触发重滚（Monaco 复用同一
    //    实例只换 model，不会重跑 onMount，靠 content 依赖补这一时序）；
    //  - cleanup 清掉上一次 decoration，杜绝重复高亮残留。
    // 每次 (line / column / content / ready) 变化各只触发一次滚动。
    useEffect(() => {
        const editor = editorRef.current
        if (!editorReady || !editor || !targetLine || targetLine < 1) return

        if (targetColumn && targetColumn > 0) {
            editor.revealPositionInCenter({ lineNumber: targetLine, column: targetColumn })
            editor.setPosition({ lineNumber: targetLine, column: targetColumn })
        } else {
            editor.revealLineInCenter(targetLine)
        }

        const decorations = editor.deltaDecorations([], [{
            range: { startLineNumber: targetLine, startColumn: 1, endLineNumber: targetLine, endColumn: 1 },
            options: {
                isWholeLine: true,
                className: 'highlighted-line',
                glyphMarginClassName: 'highlighted-glyph',
            },
        }])
        return () => {
            try { editor.deltaDecorations(decorations, []) } catch (_) {}
        }
    }, [targetLine, targetColumn, content, editorReady])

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
