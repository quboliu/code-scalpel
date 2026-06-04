'use client'

import { AtSign, FileText, FolderGit2, Image as ImageIcon, Palette, Workflow } from 'lucide-react'
import type { ReferenceKind } from '@/components/composer'

type DisplayReference = {
    kind?: string
    label?: string
}

type DisplayCommand = {
    skill_slug?: string
    builtin?: string
}

export type AdvisorDisplayMetadata = {
    references?: DisplayReference[]
    command?: DisplayCommand
}

const TONE: Record<string, string> = {
    codeset: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-700/40 dark:bg-sky-950/30 dark:text-sky-300',
    diagram_set:
        'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-700/40 dark:bg-amber-950/30 dark:text-amber-300',
    document:
        'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-700/40 dark:bg-emerald-950/30 dark:text-emerald-300',
    writing_paradigm:
        'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-700/40 dark:bg-violet-950/30 dark:text-violet-300',
    diagram_paradigm:
        'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-700/40 dark:bg-indigo-950/30 dark:text-indigo-300',
    file:
        'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700/40 dark:bg-slate-950/30 dark:text-slate-300',
}

export function parseAdvisorDisplayMetadata(metadata?: string | null): AdvisorDisplayMetadata {
    if (!metadata) return {}
    try {
        const parsed = JSON.parse(metadata)
        if (!parsed || typeof parsed !== 'object') return {}
        return parsed as AdvisorDisplayMetadata
    } catch {
        return {}
    }
}

export function formatReferenceList(metadata?: string | null) {
    const refs = parseAdvisorDisplayMetadata(metadata).references ?? []
    return refs
        .map((ref) => ref.label?.trim())
        .filter((label): label is string => Boolean(label))
        .join(', ')
}

export function MessageReferenceChips({ metadata }: { metadata?: string | null }) {
    const refs = parseAdvisorDisplayMetadata(metadata).references ?? []
    const visible = refs.filter((ref) => ref.label?.trim())
    if (visible.length === 0) return null

    return (
        <div className="mb-1.5 flex flex-wrap justify-end gap-1">
            {visible.map((ref, index) => (
                <span
                    key={`${ref.kind ?? 'reference'}:${ref.label}:${index}`}
                    className={`inline-flex max-w-[220px] items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                        TONE[ref.kind ?? ''] ?? 'border-border bg-background text-muted-foreground'
                    }`}
                >
                    <span className="shrink-0">{kindIcon(ref.kind)}</span>
                    <span className="truncate" title={ref.label}>
                        {ref.label}
                    </span>
                </span>
            ))}
        </div>
    )
}

function kindIcon(kind?: string) {
    const cls = 'h-3 w-3'
    switch (kind as ReferenceKind | undefined) {
        case 'codeset':
            return <FolderGit2 className={cls} />
        case 'diagram_set':
            return <ImageIcon className={cls} />
        case 'document':
        case 'file':
            return <FileText className={cls} />
        case 'writing_paradigm':
            return <Workflow className={cls} />
        case 'diagram_paradigm':
            return <Palette className={cls} />
        default:
            return <AtSign className={cls} />
    }
}
