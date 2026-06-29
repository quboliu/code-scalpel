'use client'

import React, { useCallback, useEffect, useRef } from 'react'
import { Compartment, EditorState } from '@codemirror/state'
import {
    drawSelection,
    EditorView,
    highlightActiveLine,
    highlightActiveLineGutter,
    keymap,
    lineNumbers,
} from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { bracketMatching, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language'
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search'
import { tags as t } from '@lezer/highlight'
import { StreamLanguage } from '@codemirror/language'
import { javascript } from '@codemirror/lang-javascript'
import { python } from '@codemirror/lang-python'
import { java } from '@codemirror/lang-java'
import { rust } from '@codemirror/lang-rust'
import { cpp } from '@codemirror/lang-cpp'
import { json } from '@codemirror/lang-json'
import { markdown } from '@codemirror/lang-markdown'
import { yaml } from '@codemirror/lang-yaml'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { xml } from '@codemirror/lang-xml'
import { sql } from '@codemirror/lang-sql'
import { php } from '@codemirror/lang-php'
import { go } from '@codemirror/legacy-modes/mode/go'
import { shell } from '@codemirror/legacy-modes/mode/shell'
import { toml } from '@codemirror/legacy-modes/mode/toml'
import { dockerFile } from '@codemirror/legacy-modes/mode/dockerfile'
import { properties } from '@codemirror/legacy-modes/mode/properties'
import type { AnalysisEntity, CatalogEntitiesResponse } from '@/lib/api'
import { resolveApiBase } from '@/lib/api'
import { extToLanguage, filenameToLanguage } from './constants'

const hfHighlight = HighlightStyle.define([
    { tag: t.comment, color: 'var(--cm-comment)', fontStyle: 'italic' },
    { tag: [t.keyword, t.modifier, t.controlKeyword, t.operatorKeyword, t.definitionKeyword], color: 'var(--cm-keyword)' },
    { tag: [t.string, t.special(t.string), t.regexp], color: 'var(--cm-string)' },
    { tag: [t.number, t.bool, t.null], color: 'var(--cm-number)' },
    { tag: [t.function(t.variableName), t.function(t.propertyName), t.labelName], color: 'var(--cm-func)' },
    { tag: [t.typeName, t.className, t.namespace], color: 'var(--cm-type)' },
    { tag: [t.propertyName, t.attributeName], color: 'var(--cm-prop)' },
    { tag: [t.operator, t.punctuation, t.separator], color: 'var(--cm-punc)' },
    { tag: [t.variableName], color: 'var(--cm-fg)' },
    { tag: t.heading, color: 'var(--cm-fg)', fontWeight: '700' },
])

function langFor(language: string) {
    switch (language) {
        case 'javascript':
        case 'typescript':
            return javascript({ typescript: language === 'typescript', jsx: true })
        case 'python':
            return python()
        case 'java':
            return java()
        case 'rust':
            return rust()
        case 'c':
        case 'cpp':
            return cpp()
        case 'json':
            return json()
        case 'markdown':
            return markdown()
        case 'yaml':
            return yaml()
        case 'html':
            return html()
        case 'css':
            return css()
        case 'xml':
            return xml()
        case 'sql':
            return sql()
        case 'php':
            return php()
        case 'go':
            return StreamLanguage.define(go)
        case 'shell':
            return StreamLanguage.define(shell)
        case 'ini':
        case 'properties':
            return StreamLanguage.define(properties)
        case 'toml':
            return StreamLanguage.define(toml)
        case 'dockerfile':
            return StreamLanguage.define(dockerFile)
        default:
            return []
    }
}

async function searchEntityGlobally(
    projectId: string,
    name: string,
    types: string[] = ['Function', 'Method', 'Type', 'Struct', 'Interface', 'Variable', 'Constant', 'Field'],
): Promise<{ id: string; name: string; kind: string; file: string; start_line: number; start_column?: number } | null> {
    const base = resolveApiBase()
    for (const type of types) {
        try {
            const params = new URLSearchParams({ type, search: name, page_size: '5' })
            const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null
            const res = await fetch(`${base}/projects/${projectId}/graph/catalog?${params}`, {
                headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            })
            if (!res.ok) continue
            const data: CatalogEntitiesResponse = await res.json()
            const exact = data.items?.find((item) => item.name === name)
            if (exact?.file && exact.start_line) {
                return { id: exact.element_id, name: exact.name, kind: type, file: exact.file, start_line: exact.start_line }
            }
        } catch {
            // Continue through fallback entity kinds.
        }
    }
    return null
}

interface CodeMirrorViewerProps {
    content: string
    fileName: string
    extension: string
    targetLine: number | null
    targetColumn: number | null
    truncated?: boolean
    locale: string
    projectId?: string
    declarations?: AnalysisEntity[]
    onCursorChange?: (line: number, col: number) => void
    onSelectionChange?: (selection: { startLine: number; endLine: number; selectedText: string } | null) => void
    onGoToDefinition?: (file: string, line: number, column?: number) => void
    onFindReferences?: (entityId: string, entityName: string, entityKind: string) => void
}

function wordAt(view: EditorView) {
    const pos = view.state.selection.main.head
    const line = view.state.doc.lineAt(pos)
    const offset = pos - line.from
    const text = line.text
    let start = offset
    let end = offset
    const isWord = (char: string) => /[\w$]/.test(char)
    while (start > 0 && isWord(text[start - 1])) start -= 1
    while (end < text.length && isWord(text[end])) end += 1
    const word = text.slice(start, end)
    return word ? { word, lineNumber: line.number } : null
}

export const CodeMirrorViewer = React.memo(function CodeMirrorViewer({
    content,
    fileName,
    extension,
    targetLine,
    targetColumn,
    truncated,
    locale,
    projectId,
    declarations,
    onCursorChange,
    onSelectionChange,
    onGoToDefinition,
    onFindReferences,
}: CodeMirrorViewerProps) {
    const hostRef = useRef<HTMLDivElement | null>(null)
    const viewRef = useRef<EditorView | null>(null)
    const langComp = useRef(new Compartment())
    const language = filenameToLanguage(fileName) || extToLanguage(extension)

    const declarationsRef = useRef<AnalysisEntity[] | undefined>(declarations)
    declarationsRef.current = declarations
    const projectIdRef = useRef(projectId)
    projectIdRef.current = projectId
    const onCursorChangeRef = useRef(onCursorChange)
    onCursorChangeRef.current = onCursorChange
    const onSelectionChangeRef = useRef(onSelectionChange)
    onSelectionChangeRef.current = onSelectionChange
    const onGoToDefinitionRef = useRef(onGoToDefinition)
    onGoToDefinitionRef.current = onGoToDefinition
    const onFindReferencesRef = useRef(onFindReferences)
    onFindReferencesRef.current = onFindReferences

    const goToDefinition = useCallback(async (view: EditorView) => {
        const token = wordAt(view)
        if (!token) return false

        const decls = declarationsRef.current
        if (decls) {
            let match = decls.find(
                (item) =>
                    item.name === token.word &&
                    item.start_line &&
                    item.start_line <= token.lineNumber &&
                    (item.end_line ? item.end_line >= token.lineNumber : true),
            )
            if (!match) match = decls.find((item) => item.name === token.word)
            if (match?.file && match.start_line && onGoToDefinitionRef.current) {
                onGoToDefinitionRef.current(match.file, match.start_line, match.start_column)
                return true
            }
        }

        if (projectIdRef.current && onGoToDefinitionRef.current) {
            const found = await searchEntityGlobally(projectIdRef.current, token.word)
            if (found) {
                onGoToDefinitionRef.current(found.file, found.start_line, found.start_column)
                return true
            }
        }
        return false
    }, [])

    const findReferences = useCallback(async (view: EditorView) => {
        const token = wordAt(view)
        if (!token) return false

        const decls = declarationsRef.current
        if (decls) {
            let match = decls.find(
                (item) =>
                    item.name === token.word &&
                    item.start_line &&
                    item.start_line <= token.lineNumber &&
                    (item.end_line ? item.end_line >= token.lineNumber : true),
            )
            if (!match) match = decls.find((item) => item.name === token.word)
            if (match && onFindReferencesRef.current) {
                onFindReferencesRef.current(match.id, match.name, match.kind)
                return true
            }
        }

        if (projectIdRef.current && onFindReferencesRef.current) {
            const found = await searchEntityGlobally(projectIdRef.current, token.word)
            if (found) {
                onFindReferencesRef.current(found.id, found.name, found.kind)
                return true
            }
        }
        return false
    }, [])

    useEffect(() => {
        if (!hostRef.current) return
        const state = EditorState.create({
            doc: content,
            extensions: [
                EditorState.readOnly.of(true),
                EditorView.editable.of(false),
                lineNumbers(),
                highlightActiveLineGutter(),
                highlightActiveLine(),
                drawSelection(),
                history(),
                indentOnInput(),
                bracketMatching(),
                highlightSelectionMatches(),
                keymap.of([
                    {
                        key: 'F12',
                        run: (view) => {
                            void goToDefinition(view)
                            return true
                        },
                    },
                    {
                        key: 'Shift-F12',
                        run: (view) => {
                            void findReferences(view)
                            return true
                        },
                    },
                    ...defaultKeymap,
                    ...historyKeymap,
                    ...searchKeymap,
                ]),
                syntaxHighlighting(hfHighlight),
                langComp.current.of(langFor(language)),
                EditorView.lineWrapping,
                EditorView.updateListener.of((update) => {
                    if (!update.selectionSet) return
                    const pos = update.state.selection.main.head
                    const line = update.state.doc.lineAt(pos)
                    onCursorChangeRef.current?.(line.number, pos - line.from + 1)
                    const selection = update.state.selection.main
                    if (selection.empty) {
                        onSelectionChangeRef.current?.(null)
                    } else {
                        const from = Math.min(selection.from, selection.to)
                        const to = Math.max(selection.from, selection.to)
                        const startLine = update.state.doc.lineAt(from)
                        const endLine = update.state.doc.lineAt(to)
                        onSelectionChangeRef.current?.({
                            startLine: startLine.number,
                            endLine: endLine.number,
                            selectedText: update.state.doc.sliceString(from, to),
                        })
                    }
                }),
            ],
        })
        const view = new EditorView({ state, parent: hostRef.current })
        viewRef.current = view
        return () => view.destroy()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        const view = viewRef.current
        if (!view) return
        view.dispatch({
            changes: { from: 0, to: view.state.doc.length, insert: content },
            effects: langComp.current.reconfigure(langFor(language)),
        })
    }, [content, language])

    useEffect(() => {
        const view = viewRef.current
        if (!view || !targetLine || targetLine < 1) return
        const lineNo = Math.min(targetLine, view.state.doc.lines)
        const line = view.state.doc.line(lineNo)
        const column = Math.max(1, targetColumn || 1)
        const anchor = Math.min(line.to, line.from + column - 1)
        view.dispatch({
            selection: { anchor },
            effects: EditorView.scrollIntoView(anchor, { y: 'center' }),
        })
        view.focus()
    }, [targetLine, targetColumn, content])

    return (
        <div className="flex h-full flex-col">
            {truncated && (
                <div className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-[11px] font-medium text-amber-700">
                    {locale === 'zh'
                        ? '该文件已在服务端截断以保持浏览器流畅。'
                        : 'This file was truncated on the server to keep the browser responsive.'}
                </div>
            )}
            <div ref={hostRef} className="min-h-0 flex-1 overflow-hidden" />
        </div>
    )
})
