'use client'

import { useMemo, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { StreamLanguage } from '@codemirror/language'
import { cypher } from '@codemirror/legacy-modes/mode/cypher'
import { Loader2, Play, TerminalSquare, X } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Button } from '@/components/ui/button'
import { api, ApiError, type CypherQueryResponse, type GraphEdge, type GraphNode, type GraphQAResponse } from '@/lib/api'
import { cn } from '@/lib/utils'

import { CYPHER_TEMPLATES, renderTemplate, type CypherTemplate } from '../lib/cypherTemplates'

const HISTORY_KEY = 'cs-explorer-cypher-history'
const HISTORY_LIMIT = 30

function readHistory(): string[] {
    try {
        return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]') as string[]
    } catch {
        return []
    }
}

interface ConsoleDrawerProps {
    projectId: string
    onClose: () => void
    onMergeElements: (elementIds: string[]) => void
    onMergeGraph: (nodes: GraphNode[], edges: GraphEdge[]) => void
}

// Cypher Console：专家逃生舱（后端只读校验 + 限流 1rps/burst3 + 200 行上限）。
export function ConsoleDrawer({ projectId, onClose, onMergeElements, onMergeGraph }: ConsoleDrawerProps) {
    const t = useTranslations('graph')
    const [source, setSource] = useState('MATCH (n:Function {project_id: $projectId})\nRETURN n.name AS name, n.complexity AS complexity\nORDER BY n.complexity DESC LIMIT 10')
    const [template, setTemplate] = useState<CypherTemplate | null>(null)
    const [paramValues, setParamValues] = useState<Record<string, string>>({})
    const [running, setRunning] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [result, setResult] = useState<CypherQueryResponse | null>(null)
    const [history, setHistory] = useState<string[]>(readHistory)
    // text2graph：自然语言 → 后端 /graph/qa（LLM 生成 Cypher + 子图抽取）→ 图上画布 + 展示 Cypher。
    const [question, setQuestion] = useState('')
    const [asking, setAsking] = useState(false)
    const [qaResult, setQaResult] = useState<GraphQAResponse | null>(null)
    const [qaError, setQaError] = useState<string | null>(null)

    const ask = () => {
        const trimmed = question.trim()
        if (!trimmed || asking) return
        setAsking(true)
        setQaError(null)
        setQaResult(null)
        api.graph
            .qa(projectId, trimmed)
            .then((data) => {
                setQaResult(data)
                if (data.cypher) setSource(data.cypher)
                if (data.graph && data.graph.nodes.length > 0) onMergeGraph(data.graph.nodes, data.graph.edges)
            })
            .catch((err: unknown) => setQaError(err instanceof Error ? err.message : t('consoleQaFailed')))
            .finally(() => setAsking(false))
    }

    const extensions = useMemo(() => [StreamLanguage.define(cypher)], [])

    const run = (cypherText: string) => {
        setRunning(true)
        setError(null)
        api.graph
            .query(projectId, cypherText)
            .then((data) => {
                setResult(data)
                const next = [cypherText, ...history.filter((item) => item !== cypherText)].slice(0, HISTORY_LIMIT)
                setHistory(next)
                localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
            })
            .catch((err: unknown) => {
                if (err instanceof ApiError && err.status === 429) {
                    setError(t('consoleRateLimited'))
                } else {
                    setError(err instanceof Error ? err.message : t('consoleQueryFailed'))
                }
            })
            .finally(() => setRunning(false))
    }

    const applyTemplate = () => {
        if (!template) return
        setSource(renderTemplate(template, paramValues))
        setTemplate(null)
    }

    // 结果里的节点值带 _elementId，可捞出来上图。
    const elementIdsInResult = useMemo(() => {
        if (!result) return []
        const ids = new Set<string>()
        for (const row of result.rows) {
            for (const cell of row) {
                if (cell && typeof cell === 'object' && '_elementId' in (cell as Record<string, unknown>)) {
                    const elementId = (cell as Record<string, unknown>)._elementId
                    if (typeof elementId === 'string') ids.add(elementId)
                }
            }
        }
        return [...ids]
    }, [result])

    return (
        <div className="absolute inset-x-0 bottom-0 z-20 max-h-[46%] overflow-hidden rounded-t-xl border border-gray-200 bg-white shadow-[0_-4px_24px_rgba(0,0,0,0.08)]" data-testid="console-drawer">
            <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-950">
                    <TerminalSquare className="h-3.5 w-3.5" /> Cypher Console
                    <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-normal text-gray-500">{t('consoleBadge')}</span>
                </span>
                <span className="flex items-center gap-1">
                    <select
                        value=""
                        onChange={(event) => {
                            const found = CYPHER_TEMPLATES.find((item) => item.key === event.target.value)
                            if (found) {
                                setTemplate(found)
                                setParamValues({})
                            }
                        }}
                        className="h-7 rounded-md border border-gray-200 bg-gray-50 px-1.5 text-[11px] text-gray-600"
                        data-testid="console-template-select"
                    >
                        <option value="">{t('consoleTemplateOption')}</option>
                        {CYPHER_TEMPLATES.map((item) => (
                            <option key={item.key} value={item.key}>{t(item.labelKey)}</option>
                        ))}
                    </select>
                    <select
                        value=""
                        onChange={(event) => { if (event.target.value) setSource(event.target.value) }}
                        className="h-7 max-w-[160px] rounded-md border border-gray-200 bg-gray-50 px-1.5 text-[11px] text-gray-600"
                    >
                        <option value="">{t('consoleHistoryOption')}</option>
                        {history.map((item, historyIndex) => (
                            <option key={historyIndex} value={item}>{item.slice(0, 60).replaceAll('\n', ' ')}</option>
                        ))}
                    </select>
                    <Button type="button" size="sm" className="h-7 gap-1 px-2.5 text-xs" disabled={running} onClick={() => run(source)} data-testid="console-run">
                        {running ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Play className="h-3.5 w-3.5" />} {t('consoleRun')}
                    </Button>
                    <button type="button" onClick={onClose} aria-label={t('consoleClose')} className="ml-1 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                        <X className="h-3.5 w-3.5" />
                    </button>
                </span>
            </div>

            <div className="flex items-center gap-1.5 border-b border-gray-100 bg-gray-50/60 px-3 py-2">
                <span className="shrink-0 text-[11px] font-medium text-gray-500">{t('consoleAskLabel')}</span>
                <input
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter') ask() }}
                    placeholder={t('consoleAskPlaceholder')}
                    className="h-7 min-w-0 flex-1 rounded-md border border-gray-200 bg-white px-2 text-xs outline-none focus:border-gray-400"
                    data-testid="console-ask-input"
                />
                <Button type="button" size="sm" className="h-7 gap-1 px-2.5 text-xs" disabled={asking || !question.trim()} onClick={ask} data-testid="console-ask-btn">
                    {asking ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : t('consoleAskButton')}
                </Button>
                {asking ? <span className="shrink-0 text-[10px] text-gray-400">{t('consoleAsking')}</span> : null}
            </div>
            {qaError ? <p className="border-b border-red-100 bg-red-50 px-3 py-1.5 text-[11px] text-red-700">{qaError}</p> : null}
            {qaResult ? (
                <div className="border-b border-gray-100 bg-white px-3 py-2 text-[11px]" data-testid="console-qa-result">
                    <div className="flex items-center justify-between">
                        <span className="font-semibold text-gray-700">{t('consoleQaCypherTitle')}</span>
                        <span className="text-gray-400">
                            {qaResult.graph && qaResult.graph.nodes.length > 0
                                ? t('consoleQaGraphMerged', { nodes: qaResult.graph.nodes.length, edges: qaResult.graph.edges.length })
                                : t('consoleQaRowsOnly', { rows: qaResult.total_rows })}
                        </span>
                    </div>
                    <pre className="mt-1 max-h-20 overflow-auto rounded bg-gray-50 p-1.5 font-mono text-[10px] leading-4 text-gray-700">{qaResult.cypher || t('consoleQaNoCypher')}</pre>
                    {qaResult.answer ? <p className="mt-1 max-h-16 overflow-auto leading-4 text-gray-600">{qaResult.answer}</p> : null}
                </div>
            ) : null}
            {template ? (
                <div className="flex flex-wrap items-end gap-2 border-b border-gray-100 bg-gray-50 px-3 py-2">
                    <span className="text-[11px] font-medium text-gray-600">{t(template.labelKey)}</span>
                    {template.params.map((param) => (
                        <label key={param.name} className="flex items-center gap-1 text-[11px] text-gray-500">
                            {t(param.labelKey)}
                            <input
                                value={paramValues[param.name] || ''}
                                onChange={(event) => setParamValues((values) => ({ ...values, [param.name]: event.target.value }))}
                                placeholder={param.placeholder}
                                className="h-6 w-28 rounded border border-gray-200 bg-white px-1.5 text-[11px]"
                            />
                        </label>
                    ))}
                    <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={applyTemplate}>
                        {t('consoleTemplateApply')}
                    </Button>
                    <button type="button" className="text-[11px] text-gray-400 hover:text-gray-600" onClick={() => setTemplate(null)}>{t('consoleTemplateCancel')}</button>
                </div>
            ) : null}

            <div className="grid max-h-[calc(46vh-42px)] grid-cols-2 divide-x divide-gray-100">
                <div className="min-h-[120px] overflow-auto text-xs">
                    <CodeMirror value={source} onChange={setSource} extensions={extensions} height="100%" basicSetup={{ lineNumbers: true, foldGutter: false }} />
                </div>
                <div className="min-h-[120px] overflow-auto p-2">
                    {error ? <p className="rounded-md border border-red-100 bg-red-50 px-2 py-1.5 text-[11px] text-red-700">{error}</p> : null}
                    {result ? (
                        <>
                            <div className="mb-1.5 flex items-center justify-between text-[11px] text-gray-500">
                                <span>{t('consoleRowsLabel', { count: result.total_rows })}</span>
                                {elementIdsInResult.length > 0 ? (
                                    <button type="button" onClick={() => onMergeElements(elementIdsInResult)} className="rounded border border-gray-200 px-1.5 py-0.5 hover:bg-gray-100" data-testid="console-merge-btn">
                                        {t('consoleMergeResults', { count: elementIdsInResult.length })}
                                    </button>
                                ) : null}
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[11px]">
                                    <thead>
                                        <tr>
                                            {result.columns.map((column) => (
                                                <th key={column} className="border-b border-gray-200 px-1.5 py-1 font-semibold text-gray-700">{column}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {result.rows.slice(0, 100).map((row, rowIndex) => (
                                            <tr key={rowIndex} className={cn(rowIndex % 2 === 1 && 'bg-gray-50/60')}>
                                                {row.map((cell, cellIndex) => (
                                                    <td key={cellIndex} className="max-w-[280px] truncate border-b border-gray-100 px-1.5 py-1 font-mono text-gray-600">
                                                        {cell === null ? '∅' : typeof cell === 'object' ? JSON.stringify(cell).slice(0, 120) : String(cell)}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    ) : !error ? (
                        <p className="px-2 py-6 text-center text-[11px] text-gray-400">{t('consoleEmptyResult')}</p>
                    ) : null}
                </div>
            </div>
        </div>
    )
}
