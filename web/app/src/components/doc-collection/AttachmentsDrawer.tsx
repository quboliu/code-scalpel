'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight, FileCode, Layers } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export interface AttachmentsDrawerProps {
    framework?: string
    /** Future extraction outputs: structure / format / reasoning */
    attachments?: Record<string, unknown>
    locale?: string
}

type Section = 'framework' | 'structure' | 'format' | 'reasoning'

/**
 * Right-side collapsible drawer that shows resources bound to the current
 * document — currently the chapter skeleton (framework markdown), with slots
 * for future LLM-extracted structure / format / reasoning attachments.
 */
export function AttachmentsDrawer({ framework, attachments, locale = 'zh' }: AttachmentsDrawerProps) {
    const [open, setOpen] = useState(false)
    const [section, setSection] = useState<Section>('framework')

    const hasFramework = !!framework && framework.trim().length > 0
    const hasStructure = !!attachments?.structure
    const hasFormat = !!attachments?.format
    const hasReasoning = !!attachments?.reasoning

    const anyContent = hasFramework || hasStructure || hasFormat || hasReasoning

    if (!anyContent && !open) {
        // Show a small dimmed handle even when empty so users know the feature exists
        return (
            <button
                onClick={() => setOpen(true)}
                className="fixed right-0 top-1/2 -translate-y-1/2 rounded-l-md border border-r-0 border-border bg-card px-1.5 py-3 text-muted-foreground/40 hover:text-muted-foreground"
                title={locale === 'zh' ? '附属资料（暂无）' : 'Attachments (empty)'}
            >
                <ChevronLeft className="h-3.5 w-3.5" />
            </button>
        )
    }

    return (
        <>
            {!open && (
                <button
                    onClick={() => setOpen(true)}
                    className="fixed right-0 top-1/2 -translate-y-1/2 flex items-center gap-1 rounded-l-md border border-r-0 border-border bg-muted px-2 py-3 text-xs font-medium text-foreground hover:bg-muted/70"
                    title={locale === 'zh' ? '展开附属资料' : 'Open attachments'}
                >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span className="writing-mode-vertical [writing-mode:vertical-rl]">
                        {locale === 'zh' ? '附属资料' : 'Attachments'}
                    </span>
                </button>
            )}
            {open && (
                <div className="fixed right-0 top-0 z-30 flex h-full w-[420px] flex-col border-l border-border bg-card shadow-xl">
                    <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
                        <div className="flex items-center gap-2">
                            <Layers className="h-4 w-4 text-foreground" />
                            <h2 className="text-sm font-semibold text-foreground">
                                {locale === 'zh' ? '📎 附属资料' : '📎 Attachments'}
                            </h2>
                        </div>
                        <button
                            onClick={() => setOpen(false)}
                            className="rounded p-1 text-muted-foreground hover:text-foreground"
                            aria-label="close"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>
                    <div className="flex border-b border-border/40 bg-muted/20 text-xs">
                        <SectionTab
                            label={locale === 'zh' ? '章节骨架' : 'Framework'}
                            icon={<FileCode className="h-3 w-3" />}
                            active={section === 'framework'}
                            disabled={!hasFramework}
                            onClick={() => setSection('framework')}
                        />
                        <SectionTab
                            label={locale === 'zh' ? '结构提取' : 'Structure'}
                            active={section === 'structure'}
                            disabled={!hasStructure}
                            onClick={() => setSection('structure')}
                        />
                        <SectionTab
                            label={locale === 'zh' ? '格式规则' : 'Format'}
                            active={section === 'format'}
                            disabled={!hasFormat}
                            onClick={() => setSection('format')}
                        />
                        <SectionTab
                            label={locale === 'zh' ? '推理流' : 'Reasoning'}
                            active={section === 'reasoning'}
                            disabled={!hasReasoning}
                            onClick={() => setSection('reasoning')}
                        />
                    </div>
                    <div className="flex-1 overflow-y-auto px-4 py-3">
                        {section === 'framework' && (
                            hasFramework ? (
                                <div className="prose prose-sm prose-neutral max-w-none dark:prose-invert prose-th:border prose-th:border-border prose-th:bg-muted prose-th:px-2 prose-th:py-1 prose-td:border prose-td:border-border prose-td:px-2 prose-td:py-1">
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{framework!}</ReactMarkdown>
                                </div>
                            ) : (
                                <EmptyState text={locale === 'zh' ? '该文档没有章节骨架。骨架是由占位符组成的结构模板，用于指导后续写作。' : 'No framework for this document.'} />
                            )
                        )}
                        {section === 'structure' && (
                            hasStructure
                                ? <pre className="text-[12px] text-muted-foreground">{JSON.stringify(attachments?.structure, null, 2)}</pre>
                                : <EmptyState text={locale === 'zh' ? '尚未运行结构提取。' : 'No structure extraction yet.'} />
                        )}
                        {section === 'format' && (
                            hasFormat
                                ? <pre className="text-[12px] text-muted-foreground">{JSON.stringify(attachments?.format, null, 2)}</pre>
                                : <EmptyState text={locale === 'zh' ? '尚未运行格式提取。' : 'No format extraction yet.'} />
                        )}
                        {section === 'reasoning' && (
                            hasReasoning
                                ? <pre className="text-[12px] text-muted-foreground">{JSON.stringify(attachments?.reasoning, null, 2)}</pre>
                                : <EmptyState text={locale === 'zh' ? '尚未运行推理流提取。' : 'No reasoning extraction yet.'} />
                        )}
                    </div>
                    <div className="border-t border-border/40 bg-muted/20 px-4 py-2 text-[10px] text-muted-foreground">
                        {locale === 'zh'
                            ? '附属资料是绑定到该文档的辅助资源（结构骨架 / LLM 提取结果），不影响正文。'
                            : 'Attachments are auxiliary resources bound to this document.'}
                    </div>
                </div>
            )}
        </>
    )
}

function SectionTab({
    label, icon, active, disabled, onClick,
}: { label: string; icon?: React.ReactNode; active: boolean; disabled: boolean; onClick: () => void }) {
    return (
        <button
            onClick={() => !disabled && onClick()}
            disabled={disabled}
            className={`flex flex-1 items-center justify-center gap-1 px-2 py-2 transition-colors ${
                active
                    ? 'border-b-2 border-foreground bg-background text-foreground font-semibold'
                    : disabled
                        ? 'text-muted-foreground/30 cursor-not-allowed'
                        : 'text-muted-foreground hover:text-foreground'
            }`}
        >
            {icon}
            {label}
        </button>
    )
}

function EmptyState({ text }: { text: string }) {
    return (
        <div className="flex h-32 items-center justify-center px-4 text-center text-xs text-muted-foreground/60">
            {text}
        </div>
    )
}
