'use client'

import type { ReactNode } from 'react'
import { FileText, Loader2, Sparkles, Tags } from 'lucide-react'
import { type DocumentItem } from '@/lib/api'
import { type Locale } from '@/lib/i18n'
import { TagInput } from '@/components/doc-collection/TagInput'
import { DocSideModules } from '@/components/doc-collection/DocSideModules'
import { Tag } from '@/components/hf/Tag'

export function OwnerDocumentRail({
    doc,
    locale,
    autoTagPending,
    onAutoTag,
    onUpdate,
    onRunExtraction,
}: {
    doc: DocumentItem
    locale: Locale
    autoTagPending: boolean
    onAutoTag: () => void
    onUpdate: (data: { framework?: string; attachments?: Record<string, unknown>; tags?: string[] }) => void
    onRunExtraction: (type: 'structure' | 'format' | 'reasoning') => Promise<void>
}) {
    return (
        <div className="space-y-3">
            <section className="rounded-lg border border-gray-100 bg-white p-3 dark:border-gray-800 dark:bg-gray-950">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500">
                    <Tags className="h-3.5 w-3.5" />
                    {locale === 'zh' ? '标签' : 'Tags'}
                </div>
                <TagInput
                    value={doc.tags || []}
                    onChange={(tags) => onUpdate({ tags })}
                    placeholder={locale === 'zh' ? '新增标签，回车确认' : 'Add tag, press Enter'}
                />
                <button
                    type="button"
                    onClick={onAutoTag}
                    disabled={autoTagPending || !doc.markdown?.trim()}
                    className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-600 transition-colors hover:border-gray-300 hover:text-gray-950 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300 dark:hover:text-gray-100"
                    title={
                        !doc.markdown?.trim()
                            ? locale === 'zh' ? '请先写入正文' : 'Write some content first'
                            : locale === 'zh' ? 'AI 抽取 3-5 个核心标签' : 'AI suggests 3-5 tags'
                    }
                >
                    {autoTagPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                        <Sparkles className="h-3.5 w-3.5 text-neutral-500" />
                    )}
                    {locale === 'zh' ? 'AI 建议标签' : 'AI suggest tags'}
                </button>
            </section>

            <DocSideModules
                framework={doc.framework}
                attachments={doc.attachments}
                locale={locale}
                onUpdate={onUpdate}
                onRunExtraction={onRunExtraction}
            />
        </div>
    )
}

export function ReadOnlyDocumentRail({ doc, locale }: { doc: DocumentItem; locale: Locale }) {
    return (
        <div className="space-y-3">
            <section className="rounded-lg border border-gray-100 bg-white p-3 dark:border-gray-800 dark:bg-gray-950">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500">
                    <FileText className="h-3.5 w-3.5" />
                    {locale === 'zh' ? '文档信息' : 'Document info'}
                </div>
                <div className="grid grid-cols-2 gap-2 text-center text-[12px]">
                    <InfoMetric label={locale === 'zh' ? '字数' : 'Words'} value={doc.word_count || 0} />
                    <InfoMetric label={locale === 'zh' ? '标签' : 'Tags'} value={(doc.tags || []).length} />
                </div>
            </section>
            {(doc.tags || []).length > 0 ? (
                <section className="rounded-lg border border-gray-100 bg-white p-3 dark:border-gray-800 dark:bg-gray-950">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500">
                        <Tags className="h-3.5 w-3.5" />
                        {locale === 'zh' ? '标签' : 'Tags'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {(doc.tags || []).map((tg) => (
                            <Tag key={tg} label={`#${tg}`} variant="category" value={tg} />
                        ))}
                    </div>
                </section>
            ) : null}
        </div>
    )
}

function InfoMetric({ label, value }: { label: string; value: ReactNode }) {
    return (
        <div className="rounded-md bg-gray-50 px-2 py-2 dark:bg-gray-900">
            <div className="font-medium text-gray-950 dark:text-gray-100">{value}</div>
            <div className="mt-0.5 text-[10px] uppercase tracking-[0.06em] text-gray-400">{label}</div>
        </div>
    )
}
