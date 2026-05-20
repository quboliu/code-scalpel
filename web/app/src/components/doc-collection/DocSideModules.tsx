'use client'

import { useState, KeyboardEvent } from 'react'
import {
    Brain,
    ChevronDown,
    Eye,
    FileCode,
    Layers,
    ListTree,
    Loader2,
    Pencil,
    Play,
    Ruler,
    RotateCw,
    Trash2,
} from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

// Right-rail functional modules for the document detail page
// (task 202605201028-doc-collections-hf-redesign). Replaces the former
// slide-out AttachmentsDrawer with a persistent stack of module cards,
// modelled on the HuggingFace paper-detail right column.

type ModuleKey = 'framework' | 'structure' | 'format' | 'reasoning'
type Mode = 'preview' | 'edit'

export interface DocSideModulesProps {
    framework?: string
    attachments?: Record<string, unknown>
    locale?: string
    /** Persist a partial change (framework or attachments dict). */
    onUpdate?: (data: { framework?: string; attachments?: Record<string, unknown> }) => void
    /** Trigger an agent extraction that fills attachments[type]. */
    onRunExtraction?: (type: 'structure' | 'format' | 'reasoning') => Promise<void>
}

interface ModuleMeta {
    key: ModuleKey
    labelZh: string
    labelEn: string
    descZh: string
    descEn: string
    icon: React.ReactNode
}

const MODULES: ModuleMeta[] = [
    {
        key: 'framework',
        labelZh: '框架',
        labelEn: 'Framework',
        descZh: '文档的章节骨架，用占位符标记结构。可手动编辑。',
        descEn: 'Chapter skeleton with placeholders. Manually editable.',
        icon: <FileCode className="h-3.5 w-3.5" />,
    },
    {
        key: 'structure',
        labelZh: '结构提取',
        labelEn: 'Structure',
        descZh: 'Agent 抽取：章节提纲、关键概念、概念关系。',
        descEn: 'Agent extraction: outline, key concepts, relations.',
        icon: <ListTree className="h-3.5 w-3.5" />,
    },
    {
        key: 'format',
        labelZh: '格式规则',
        labelEn: 'Format',
        descZh: 'Agent 抽取：文档采用的写作约定与风格。',
        descEn: 'Agent extraction: writing conventions and style.',
        icon: <Ruler className="h-3.5 w-3.5" />,
    },
    {
        key: 'reasoning',
        labelZh: '推理流',
        labelEn: 'Reasoning',
        descZh: 'Agent 抽取：论证主线、子论点与反驳关系。',
        descEn: 'Agent extraction: argument chain, sub-claims, rebuttals.',
        icon: <Brain className="h-3.5 w-3.5" />,
    },
]

const PROSE_CLASS =
    'prose prose-sm prose-neutral max-w-none dark:prose-invert prose-th:border prose-th:border-border prose-th:bg-muted prose-th:px-2 prose-th:py-1 prose-td:border prose-td:border-border prose-td:px-2 prose-td:py-1 prose-pre:bg-muted prose-code:before:content-none prose-code:after:content-none prose-code:rounded prose-code:bg-muted prose-code:px-1 prose-code:py-0.5'

function readValue(key: ModuleKey, framework: string | undefined, attachments: Record<string, unknown> | undefined): string {
    if (key === 'framework') return framework || ''
    const v = attachments?.[key]
    if (typeof v === 'string') return v
    if (v == null) return ''
    return JSON.stringify(v, null, 2)
}

export function DocSideModules({ framework, attachments, locale = 'zh', onUpdate, onRunExtraction }: DocSideModulesProps) {
    // Modules carrying content start expanded; framework is expanded by default.
    const [expanded, setExpanded] = useState<Set<ModuleKey>>(() => {
        const s = new Set<ModuleKey>(['framework'])
        for (const m of MODULES) {
            if (readValue(m.key, framework, attachments).trim()) s.add(m.key)
        }
        return s
    })

    const toggle = (key: ModuleKey) =>
        setExpanded((prev) => {
            const next = new Set(prev)
            if (next.has(key)) next.delete(key)
            else next.add(key)
            return next
        })

    return (
        <aside className="space-y-3">
            <div className="flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Layers className="h-3.5 w-3.5" />
                {locale === 'zh' ? '功能模块' : 'Modules'}
            </div>
            {MODULES.map((meta) => (
                <ModuleCard
                    key={meta.key}
                    meta={meta}
                    locale={locale}
                    value={readValue(meta.key, framework, attachments)}
                    expanded={expanded.has(meta.key)}
                    onToggle={() => toggle(meta.key)}
                    attachments={attachments}
                    onUpdate={onUpdate}
                    onRunExtraction={onRunExtraction}
                />
            ))}
        </aside>
    )
}

function ModuleCard({
    meta,
    locale,
    value,
    expanded,
    onToggle,
    attachments,
    onUpdate,
    onRunExtraction,
}: {
    meta: ModuleMeta
    locale: string
    value: string
    expanded: boolean
    onToggle: () => void
    attachments?: Record<string, unknown>
    onUpdate?: DocSideModulesProps['onUpdate']
    onRunExtraction?: DocSideModulesProps['onRunExtraction']
}) {
    const [mode, setMode] = useState<Mode>('preview')
    const [draft, setDraft] = useState<string | null>(null)
    const [running, setRunning] = useState(false)

    const isAgent = meta.key !== 'framework'
    const hasContent = value.trim().length > 0
    const editorValue = draft ?? value

    const persist = (next: string) => {
        if (!onUpdate || next === value) return
        if (meta.key === 'framework') {
            onUpdate({ framework: next })
        } else {
            const updated = { ...(attachments || {}), [meta.key]: next }
            if (next.trim() === '') delete updated[meta.key]
            onUpdate({ attachments: updated })
        }
    }

    const handleBlur = () => {
        if (draft !== null) {
            persist(draft)
            setDraft(null)
        }
    }

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault()
            ;(e.target as HTMLTextAreaElement).blur()
        }
    }

    const handleRun = async () => {
        if (!onRunExtraction || !isAgent) return
        setRunning(true)
        try {
            await onRunExtraction(meta.key as 'structure' | 'format' | 'reasoning')
            setMode('preview')
        } catch (err) {
            console.warn('[DocSideModules] run extraction failed:', err)
        } finally {
            setRunning(false)
        }
    }

    const handleClear = () => {
        if (!isAgent || !onUpdate) return
        if (!confirm(locale === 'zh' ? '确定清空该模块内容？' : 'Clear this module?')) return
        const updated = { ...(attachments || {}) }
        delete updated[meta.key]
        onUpdate({ attachments: updated })
    }

    return (
        <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
            {/* Header */}
            <button
                onClick={onToggle}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left transition-colors hover:bg-muted/40"
            >
                <span className="text-foreground">{meta.icon}</span>
                <span className="text-sm font-medium text-foreground">
                    {locale === 'zh' ? meta.labelZh : meta.labelEn}
                </span>
                {hasContent && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                <ChevronDown
                    className={`ml-auto h-4 w-4 text-muted-foreground transition-transform ${expanded ? '' : '-rotate-90'}`}
                />
            </button>

            {expanded && (
                <div className="border-t border-border/40">
                    {/* Toolbar */}
                    <div className="flex items-center justify-between gap-2 border-b border-border/30 bg-muted/20 px-3 py-1.5">
                        <p className="line-clamp-1 flex-1 text-[10px] leading-4 text-muted-foreground">
                            {locale === 'zh' ? meta.descZh : meta.descEn}
                        </p>
                        <div className="flex shrink-0 items-center gap-1">
                            {isAgent && (
                                <>
                                    <button
                                        onClick={handleRun}
                                        disabled={running}
                                        className="flex items-center gap-1 rounded border border-border bg-foreground px-1.5 py-0.5 text-[10px] font-medium text-background hover:opacity-90 disabled:opacity-50"
                                        title={locale === 'zh' ? '运行 agent 抽取' : 'Run agent extraction'}
                                    >
                                        {running ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                        ) : hasContent ? (
                                            <RotateCw className="h-3 w-3" />
                                        ) : (
                                            <Play className="h-3 w-3" />
                                        )}
                                        {hasContent
                                            ? locale === 'zh' ? '重跑' : 'Re-run'
                                            : locale === 'zh' ? '运行' : 'Run'}
                                    </button>
                                    {hasContent && (
                                        <button
                                            onClick={handleClear}
                                            className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                                            title={locale === 'zh' ? '清空' : 'Clear'}
                                        >
                                            <Trash2 className="h-3 w-3" />
                                        </button>
                                    )}
                                </>
                            )}
                            <div className="flex overflow-hidden rounded border border-border">
                                <button
                                    onClick={() => setMode('preview')}
                                    className={`flex items-center px-1.5 py-0.5 text-[10px] ${mode === 'preview' ? 'bg-foreground text-background' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                                    title={locale === 'zh' ? '预览' : 'Preview'}
                                >
                                    <Eye className="h-3 w-3" />
                                </button>
                                <button
                                    onClick={() => setMode('edit')}
                                    className={`flex items-center px-1.5 py-0.5 text-[10px] ${mode === 'edit' ? 'bg-foreground text-background' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                                    title={locale === 'zh' ? '编辑' : 'Edit'}
                                >
                                    <Pencil className="h-3 w-3" />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Body */}
                    <div className="max-h-[420px] overflow-y-auto px-3 py-2.5">
                        {mode === 'preview' ? (
                            hasContent ? (
                                <div className={PROSE_CLASS}>
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{value}</ReactMarkdown>
                                </div>
                            ) : (
                                <div className="flex flex-col items-center gap-2 py-6 text-center">
                                    <p className="text-[11px] text-muted-foreground/70">
                                        {isAgent
                                            ? locale === 'zh' ? '尚未运行该 agent 抽取' : 'Agent extraction not run yet'
                                            : locale === 'zh' ? '该文档暂无框架' : 'No framework yet'}
                                    </p>
                                    {isAgent ? (
                                        <button
                                            onClick={handleRun}
                                            disabled={running}
                                            className="flex items-center gap-1.5 rounded-md border border-border bg-foreground px-2.5 py-1 text-[11px] font-medium text-background hover:opacity-90 disabled:opacity-50"
                                        >
                                            {running ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <Play className="h-3.5 w-3.5" />
                                            )}
                                            {locale === 'zh' ? '运行抽取' : 'Run extraction'}
                                        </button>
                                    ) : (
                                        <button
                                            onClick={() => setMode('edit')}
                                            className="rounded border border-border px-2 py-0.5 text-[11px] text-foreground hover:bg-muted"
                                        >
                                            {locale === 'zh' ? '开始编辑' : 'Start editing'}
                                        </button>
                                    )}
                                </div>
                            )
                        ) : (
                            <textarea
                                value={editorValue}
                                onChange={(e) => setDraft(e.target.value)}
                                onBlur={handleBlur}
                                onKeyDown={handleKeyDown}
                                placeholder={locale === 'zh'
                                    ? '输入 markdown…（失焦或 ⌘/Ctrl+Enter 保存）'
                                    : 'Markdown…(save on blur or ⌘/Ctrl+Enter)'}
                                className="h-[300px] w-full resize-none rounded-md border border-input bg-background p-2 font-mono text-[11px] leading-5 outline-none focus:ring-1 focus:ring-ring/40"
                                spellCheck={false}
                            />
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
