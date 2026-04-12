'use client'

import { useEffect, useState, KeyboardEvent } from 'react'
import { ChevronLeft, Eye, FileCode, Layers, Loader2, Pencil, Play, RotateCw, Trash2, X } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export interface AttachmentsDrawerProps {
    framework?: string
    attachments?: Record<string, unknown>
    locale?: string
    /** Persist a partial change (framework or attachments dict). */
    onUpdate?: (data: { framework?: string; attachments?: Record<string, unknown> }) => void
    /** Trigger an agent workflow that fills attachments[type]. */
    onRunExtraction?: (type: 'structure' | 'format' | 'reasoning') => Promise<void>
}

type Section = 'framework' | 'structure' | 'format' | 'reasoning'
type Mode = 'preview' | 'edit'

const SECTIONS: { key: Section; labelZh: string; labelEn: string; descZh: string; descEn: string; icon?: React.ReactNode }[] = [
    {
        key: 'framework',
        labelZh: '章节骨架',
        labelEn: 'Framework',
        descZh: '人工撰写的章节骨架，用占位符标记结构',
        descEn: 'Hand-written chapter skeleton with placeholders',
        icon: <FileCode className="h-3 w-3" />,
    },
    {
        key: 'structure',
        labelZh: '结构提取',
        labelEn: 'Structure',
        descZh: 'Agent 工作流：从正文提取章节提纲、关键概念、概念关系',
        descEn: 'Agent workflow: chapter outline, key concepts, relations',
    },
    {
        key: 'format',
        labelZh: '格式规则',
        labelEn: 'Format',
        descZh: 'Agent 工作流：归纳文档采用的写作约定与风格',
        descEn: 'Agent workflow: writing conventions and style',
    },
    {
        key: 'reasoning',
        labelZh: '推理流',
        labelEn: 'Reasoning',
        descZh: 'Agent 工作流：拆解论证主线、子论点和反驳关系',
        descEn: 'Agent workflow: argument chain, sub-claims, rebuttals',
    },
]

const PROSE_CLASS =
    'prose prose-sm prose-neutral max-w-none dark:prose-invert prose-th:border prose-th:border-border prose-th:bg-muted prose-th:px-2 prose-th:py-1 prose-td:border prose-td:border-border prose-td:px-2 prose-td:py-1 prose-pre:bg-muted prose-code:before:content-none prose-code:after:content-none prose-code:rounded prose-code:bg-muted prose-code:px-1 prose-code:py-0.5'

function readSectionValue(section: Section, framework: string | undefined, attachments: Record<string, unknown> | undefined): string {
    if (section === 'framework') return framework || ''
    const v = attachments?.[section]
    if (typeof v === 'string') return v
    if (v == null) return ''
    return JSON.stringify(v, null, 2)
}

/**
 * Right-side drawer holding resources bound to the current document:
 * - Framework: hand-written chapter skeleton (manual edit only).
 * - Structure / Format / Reasoning: outputs of three predefined agent
 *   workflows. Each tab has a "Run agent" button that triggers the
 *   workflow on the backend; results are stored in the document's
 *   attachments dict and rendered as markdown. Manual editing remains
 *   available as an override for any section.
 *
 * Closeable via the close button, ESC key, or backdrop click. The panel
 * sits at z-[60] so it floats above the sticky top navbar (z-50).
 */
export function AttachmentsDrawer({ framework, attachments, locale = 'zh', onUpdate, onRunExtraction }: AttachmentsDrawerProps) {
    const [open, setOpen] = useState(false)
    const [section, setSection] = useState<Section>('framework')
    const [mode, setMode] = useState<Mode>('preview')
    const [draft, setDraft] = useState<string | null>(null)
    const [running, setRunning] = useState<Section | null>(null)

    // Reset draft when section / source changes
    useEffect(() => {
        setDraft(null)
    }, [section, framework, attachments])

    // ESC closes drawer
    useEffect(() => {
        if (!open) return
        const handle = (e: globalThis.KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false)
        }
        window.addEventListener('keydown', handle)
        return () => window.removeEventListener('keydown', handle)
    }, [open])

    const currentValue = readSectionValue(section, framework, attachments)
    const editorValue = draft ?? currentValue
    const currentMeta = SECTIONS.find((s) => s.key === section)!
    const isAgentSection = section !== 'framework'

    const persist = (next: string) => {
        if (!onUpdate) return
        if (next === currentValue) return
        if (section === 'framework') {
            onUpdate({ framework: next })
        } else {
            const updated = { ...(attachments || {}), [section]: next }
            if (next.trim() === '') delete updated[section]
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

    const handleRunAgent = async () => {
        if (!onRunExtraction || !isAgentSection) return
        setRunning(section)
        try {
            await onRunExtraction(section as 'structure' | 'format' | 'reasoning')
            setMode('preview')
        } catch (err) {
            console.warn('[AttachmentsDrawer] run extraction failed:', err)
        } finally {
            setRunning(null)
        }
    }

    const handleClear = () => {
        if (!isAgentSection || !onUpdate) return
        if (!confirm(locale === 'zh' ? '确定清空该附属内容？' : 'Clear this attachment?')) return
        const updated = { ...(attachments || {}) }
        delete updated[section]
        onUpdate({ attachments: updated })
    }

    if (!open) {
        return (
            <button
                onClick={() => setOpen(true)}
                className="fixed right-0 top-1/2 -translate-y-1/2 z-30 flex items-center gap-1 rounded-l-md border border-r-0 border-border bg-card px-2 py-3 text-xs font-medium text-foreground hover:bg-muted"
                title={locale === 'zh' ? '展开附属资料' : 'Open attachments'}
            >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span className="[writing-mode:vertical-rl]">
                    {locale === 'zh' ? '附属资料' : 'Attachments'}
                </span>
            </button>
        )
    }

    return (
        <>
            {/* Backdrop — click to close. z-[60] floats above the sticky top navbar (z-50). */}
            <button
                aria-label="close-backdrop"
                onClick={() => setOpen(false)}
                className="fixed inset-0 z-[60] cursor-default bg-foreground/20 backdrop-blur-[1px]"
            />
            {/* Drawer panel */}
            <div className="fixed right-0 top-0 z-[70] flex h-full w-[520px] max-w-[95vw] flex-col border-l border-border bg-card shadow-2xl">
                <div className="flex items-center justify-between border-b border-border/60 bg-card px-4 py-3">
                    <div className="flex items-center gap-2">
                        <Layers className="h-4 w-4 text-foreground" />
                        <h2 className="text-sm font-semibold text-foreground">
                            {locale === 'zh' ? '📎 附属资料' : '📎 Attachments'}
                        </h2>
                    </div>
                    <button
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                        aria-label="close"
                        title={locale === 'zh' ? '关闭（ESC）' : 'Close (ESC)'}
                    >
                        <X className="h-3.5 w-3.5" />
                        {locale === 'zh' ? '关闭' : 'Close'}
                    </button>
                </div>

                {/* Section tabs */}
                <div className="flex border-b border-border/40 bg-muted/20 text-xs">
                    {SECTIONS.map((s) => {
                        const has = readSectionValue(s.key, framework, attachments).trim().length > 0
                        const active = section === s.key
                        return (
                            <button
                                key={s.key}
                                onClick={() => { setSection(s.key); setMode('preview') }}
                                className={`relative flex flex-1 items-center justify-center gap-1 px-2 py-2 transition-colors ${
                                    active
                                        ? 'border-b-2 border-foreground bg-background font-semibold text-foreground'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                {s.icon}
                                {locale === 'zh' ? s.labelZh : s.labelEn}
                                {has && (
                                    <span className="ml-0.5 inline-block h-1.5 w-1.5 rounded-full bg-foreground/60" />
                                )}
                            </button>
                        )
                    })}
                </div>

                {/* Section header: description + actions */}
                <div className="flex items-start justify-between gap-3 border-b border-border/40 px-4 py-2">
                    <p className="flex-1 text-[11px] leading-4 text-muted-foreground">
                        {locale === 'zh' ? currentMeta.descZh : currentMeta.descEn}
                    </p>
                    <div className="flex shrink-0 items-center gap-1.5">
                        {isAgentSection && (
                            <>
                                <button
                                    onClick={handleRunAgent}
                                    disabled={running === section}
                                    className="flex items-center gap-1 rounded-md border border-border bg-foreground px-2 py-1 text-[11px] font-medium text-background hover:opacity-90 disabled:opacity-50"
                                    title={locale === 'zh' ? '触发该 agent 工作流' : 'Run this agent workflow'}
                                >
                                    {running === section ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : currentValue.trim() ? (
                                        <RotateCw className="h-3 w-3" />
                                    ) : (
                                        <Play className="h-3 w-3" />
                                    )}
                                    {currentValue.trim()
                                        ? (locale === 'zh' ? '重跑' : 'Re-run')
                                        : (locale === 'zh' ? '运行 agent' : 'Run agent')}
                                </button>
                                {currentValue.trim() && (
                                    <button
                                        onClick={handleClear}
                                        className="rounded p-1 text-muted-foreground hover:text-destructive"
                                        title={locale === 'zh' ? '清空' : 'Clear'}
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </>
                        )}
                        <div className="flex overflow-hidden rounded-md border border-border">
                            <button
                                onClick={() => setMode('preview')}
                                className={`flex items-center gap-1 px-1.5 py-0.5 text-[11px] ${mode === 'preview' ? 'bg-foreground text-background' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                            >
                                <Eye className="h-3 w-3" />
                                {locale === 'zh' ? '预览' : 'Preview'}
                            </button>
                            <button
                                onClick={() => setMode('edit')}
                                className={`flex items-center gap-1 px-1.5 py-0.5 text-[11px] ${mode === 'edit' ? 'bg-foreground text-background' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                            >
                                <Pencil className="h-3 w-3" />
                                {locale === 'zh' ? '编辑' : 'Edit'}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto px-4 py-3">
                    {mode === 'preview' ? (
                        currentValue.trim() ? (
                            <div className={PROSE_CLASS}>
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>{currentValue}</ReactMarkdown>
                            </div>
                        ) : isAgentSection ? (
                            <div className="flex h-40 flex-col items-center justify-center gap-3 px-4 text-center">
                                <p className="text-xs text-muted-foreground/70">
                                    {locale === 'zh'
                                        ? '尚未运行该 agent。点击右上「运行 agent」触发工作流，结果会自动写入此 tab。'
                                        : 'Agent has not run yet. Click "Run agent" to trigger the workflow.'}
                                </p>
                                <button
                                    onClick={handleRunAgent}
                                    disabled={running === section}
                                    className="flex items-center gap-1.5 rounded-md border border-border bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:opacity-90 disabled:opacity-50"
                                >
                                    {running === section ? (
                                        <>
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            {locale === 'zh' ? '运行中…' : 'Running…'}
                                        </>
                                    ) : (
                                        <>
                                            <Play className="h-3.5 w-3.5" />
                                            {locale === 'zh' ? '运行 agent' : 'Run agent'}
                                        </>
                                    )}
                                </button>
                                <p className="text-[10px] text-muted-foreground/50">
                                    {locale === 'zh' ? '或切到「编辑」手动写入' : 'Or switch to Edit to write manually'}
                                </p>
                            </div>
                        ) : (
                            <div className="flex h-32 flex-col items-center justify-center gap-2 px-4 text-center text-xs text-muted-foreground/60">
                                <p>
                                    {locale === 'zh' ? '该文档没有章节骨架。点击「编辑」开始添加。' : 'No framework yet. Click Edit to add.'}
                                </p>
                                <button
                                    onClick={() => setMode('edit')}
                                    className="rounded border border-border px-2 py-0.5 text-[11px] text-foreground hover:bg-muted"
                                >
                                    {locale === 'zh' ? '开始编辑' : 'Start editing'}
                                </button>
                            </div>
                        )
                    ) : (
                        <textarea
                            value={editorValue}
                            onChange={(e) => setDraft(e.target.value)}
                            onBlur={handleBlur}
                            onKeyDown={handleKeyDown}
                            placeholder={locale === 'zh'
                                ? '在此输入 markdown 内容…\n（失焦或 ⌘/Ctrl+Enter 自动保存）'
                                : 'Markdown content here…\n(Auto-save on blur or ⌘/Ctrl+Enter)'}
                            className="h-full min-h-[400px] w-full resize-none rounded-md border border-input bg-background p-3 font-mono text-[12px] leading-5 outline-none focus:ring-1 focus:ring-ring/40"
                            spellCheck={false}
                        />
                    )}
                </div>

                <div className="border-t border-border/40 bg-muted/20 px-4 py-2 text-[10px] text-muted-foreground">
                    {locale === 'zh'
                        ? '附属资料绑定到本文档，独立于正文。ESC / 点灰色区域 / 关闭按钮 三种方式都能关闭。'
                        : 'Bound to this document, separate from the body. Close via ESC / backdrop / close button.'}
                </div>
            </div>
        </>
    )
}
