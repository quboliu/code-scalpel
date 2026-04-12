'use client'

import { useEffect, useState, KeyboardEvent } from 'react'
import { ChevronLeft, Eye, FileCode, Layers, Pencil, X } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export interface AttachmentsDrawerProps {
    framework?: string
    attachments?: Record<string, unknown>
    locale?: string
    onUpdate?: (data: { framework?: string; attachments?: Record<string, unknown> }) => void
}

type Section = 'framework' | 'structure' | 'format' | 'reasoning'
type Mode = 'edit' | 'preview'

const SECTIONS: { key: Section; labelZh: string; labelEn: string; icon?: React.ReactNode }[] = [
    { key: 'framework', labelZh: '章节骨架', labelEn: 'Framework', icon: <FileCode className="h-3 w-3" /> },
    { key: 'structure', labelZh: '结构提取', labelEn: 'Structure' },
    { key: 'format', labelZh: '格式规则', labelEn: 'Format' },
    { key: 'reasoning', labelZh: '推理流', labelEn: 'Reasoning' },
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
 * Right-side drawer that holds resources bound to the current document:
 * chapter skeleton (framework), and three attachment slots
 * (structure / format / reasoning) reserved for LLM extraction outputs.
 *
 * All four sections are editable as markdown. Saves on blur via onUpdate.
 * Closeable via the X button, ESC key, or backdrop click.
 */
export function AttachmentsDrawer({ framework, attachments, locale = 'zh', onUpdate }: AttachmentsDrawerProps) {
    const [open, setOpen] = useState(false)
    const [section, setSection] = useState<Section>('framework')
    const [mode, setMode] = useState<Mode>('preview')
    const [draft, setDraft] = useState<string | null>(null)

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

    const persist = (next: string) => {
        if (!onUpdate) return
        if (next === currentValue) return
        if (section === 'framework') {
            onUpdate({ framework: next })
        } else {
            const updated = { ...(attachments || {}), [section]: next }
            // Drop empty values to keep the dict clean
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

    if (!open) {
        return (
            <button
                onClick={() => setOpen(true)}
                className="fixed right-0 top-1/2 -translate-y-1/2 flex items-center gap-1 rounded-l-md border border-r-0 border-border bg-card px-2 py-3 text-xs font-medium text-foreground hover:bg-muted"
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
            {/* Backdrop — click to close */}
            <button
                aria-label="close-backdrop"
                onClick={() => setOpen(false)}
                className="fixed inset-0 z-20 cursor-default bg-foreground/10 backdrop-blur-[1px]"
            />
            {/* Drawer panel */}
            <div className="fixed right-0 top-0 z-30 flex h-full w-[480px] flex-col border-l border-border bg-card shadow-2xl">
                <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
                    <div className="flex items-center gap-2">
                        <Layers className="h-4 w-4 text-foreground" />
                        <h2 className="text-sm font-semibold text-foreground">
                            {locale === 'zh' ? '📎 附属资料' : '📎 Attachments'}
                        </h2>
                    </div>
                    <button
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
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

                {/* Mode toggle */}
                <div className="flex items-center justify-between border-b border-border/40 px-4 py-2">
                    <span className="text-[11px] text-muted-foreground">
                        {section === 'framework' && (locale === 'zh' ? '章节骨架，由占位符组成的结构模板' : 'Chapter skeleton')}
                        {section === 'structure' && (locale === 'zh' ? '从文档中提取的结构化数据' : 'Structured data extracted from doc')}
                        {section === 'format' && (locale === 'zh' ? '文档采用的格式规则' : 'Format rules')}
                        {section === 'reasoning' && (locale === 'zh' ? '文档背后的推理流程' : 'Reasoning chain')}
                    </span>
                    <div className="flex overflow-hidden rounded-md border border-border">
                        <button
                            onClick={() => setMode('preview')}
                            className={`flex items-center gap-1 px-2 py-0.5 text-[11px] ${mode === 'preview' ? 'bg-foreground text-background' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                        >
                            <Eye className="h-3 w-3" />
                            {locale === 'zh' ? '预览' : 'Preview'}
                        </button>
                        <button
                            onClick={() => setMode('edit')}
                            className={`flex items-center gap-1 px-2 py-0.5 text-[11px] ${mode === 'edit' ? 'bg-foreground text-background' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                        >
                            <Pencil className="h-3 w-3" />
                            {locale === 'zh' ? '编辑' : 'Edit'}
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto px-4 py-3">
                    {mode === 'preview' ? (
                        currentValue.trim() ? (
                            <div className={PROSE_CLASS}>
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>{currentValue}</ReactMarkdown>
                            </div>
                        ) : (
                            <div className="flex h-32 flex-col items-center justify-center gap-2 px-4 text-center text-xs text-muted-foreground/60">
                                <p>
                                    {section === 'framework'
                                        ? locale === 'zh' ? '该文档没有章节骨架。点击右上「编辑」开始添加。' : 'No framework yet. Click Edit to add.'
                                        : locale === 'zh' ? '该附属还没有内容。点击右上「编辑」开始添加，或等待 LLM 提取。' : 'No content yet. Click Edit to add manually.'}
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
                        ? '附属资料是绑定到该文档的辅助资源，独立于正文，按 ESC 或点击灰色区域可关闭。'
                        : 'Auxiliary resources bound to this document. ESC or click outside to close.'}
                </div>
            </div>
        </>
    )
}
