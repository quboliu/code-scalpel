'use client'

import type { SpaceFileItem } from '@/lib/api'
import { type Locale } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { engineDot, engineLabel } from './diagram-sets-model'
import { DiagramSkeletonMasonry } from './DiagramMasonryGrid'

export function SpaceDiagramSection({
    files,
    isLoading,
    locale,
    onOpen,
}: {
    files: SpaceFileItem[]
    isLoading: boolean
    locale: Locale
    onOpen: (file: SpaceFileItem) => void
}) {
    const zh = locale === 'zh'
    if (isLoading) {
        return (
            <section className="mt-6 space-y-3">
                <SectionTitle title={zh ? '来自我的 codeset' : 'From my codesets'} count={undefined} />
                <DiagramSkeletonMasonry count={3} />
            </section>
        )
    }
    if (files.length === 0) return null

    return (
        <section className="mt-6 space-y-3">
            <SectionTitle title={zh ? '来自我的 codeset' : 'From my codesets'} count={files.length} />
            <div className="flex items-start gap-4">
                {files.map((file) => (
                    <SpaceDiagramTile key={file.id} file={file} locale={locale} onOpen={() => onOpen(file)} />
                ))}
            </div>
        </section>
    )
}

function SpaceDiagramTile({ file, locale, onOpen }: { file: SpaceFileItem; locale: Locale; onOpen: () => void }) {
    return (
        <button
            type="button"
            onClick={onOpen}
            className="group block min-w-0 flex-1 overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-sm transition hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
        >
            <div className="relative flex min-h-[150px] flex-col gap-2 bg-gradient-to-b from-gray-50 to-white p-4 dark:from-gray-900 dark:to-gray-950">
                <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: engineDot(file.file_kind) }} />
                    {engineLabel(file.file_kind)}
                </div>
                <div className="line-clamp-3 text-[15px] font-semibold text-gray-800 dark:text-gray-100">{file.name}</div>
                <p className="line-clamp-2 text-xs text-gray-500">{file.project_name}</p>
                <p className="mt-auto truncate font-mono text-[11px] text-gray-400">{file.path}</p>
                <div className="mt-1 text-[11px] text-gray-400">{formatDate(file.updated_at, locale)}</div>
            </div>
        </button>
    )
}

function SectionTitle({ title, count }: { title: string; count?: number }) {
    return (
        <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-neutral-900">{title}</h2>
            {count !== undefined && (
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-500">{count}</span>
            )}
        </div>
    )
}
