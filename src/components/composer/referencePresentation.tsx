'use client'

import type { ReactNode } from 'react'
import { AtSign, BookOpen, Code2, FileText, GitBranch, Layers3, Package, PenTool, Sparkles } from 'lucide-react'
import type { GraphEngine } from '@/components/graph-renderer'
import type { CandidateItem, ReferenceKind, ReferenceKindConfig } from './types'

export type ReferenceKindPresentation = {
    kind: ReferenceKind
    label: string
    description: string
    tone: string
    icon: ReactNode
}

type ReferenceKindPresentationOptions = {
    iconClassName?: string
}

const REFERENCE_KIND_DESCRIPTIONS: Record<ReferenceKind, string> = {
    codeset: 'Project context',
    diagram_set: 'Rendered diagram',
    document: 'Markdown source',
    writing_paradigm: 'Writing pattern',
    diagram_paradigm: 'Diagram pattern',
    file: 'Repository file',
    symbol: 'Code symbol',
    paradigm: 'Paradigm reference',
    asset: 'Asset paradigm reference',
}

const REFERENCE_KIND_TONES: Record<ReferenceKind, string> = {
    codeset: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-700/40 dark:bg-sky-950/30 dark:text-sky-300',
    diagram_set:
        'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-700/40 dark:bg-amber-950/30 dark:text-amber-300',
    document:
        'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-700/40 dark:bg-emerald-950/30 dark:text-emerald-300',
    writing_paradigm:
        'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-700/40 dark:bg-violet-950/30 dark:text-violet-300',
    diagram_paradigm:
        'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-700/40 dark:bg-indigo-950/30 dark:text-indigo-300',
    symbol:
        'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-700/40 dark:bg-rose-950/30 dark:text-rose-300',
    file:
        'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700/40 dark:bg-slate-950/30 dark:text-slate-300',
    paradigm:
        'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-700/40 dark:bg-violet-950/30 dark:text-violet-300',
    asset:
        'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-700/40 dark:bg-blue-950/30 dark:text-blue-300',
}

const RENDERABLE_DIAGRAM_ENGINES = new Set(['mermaid', 'graphviz', 'd2', 'plantuml'])

export function referenceKindLabel(referenceKinds: ReferenceKindConfig[], kind: ReferenceKind): string {
    return referenceKinds.find((cfg) => cfg.kind === kind)?.label ?? kind
}

export function referenceKindDescription(kind: ReferenceKind): string {
    return REFERENCE_KIND_DESCRIPTIONS[kind] ?? 'Reference'
}

export function referenceKindTone(kind: ReferenceKind): string {
    return REFERENCE_KIND_TONES[kind]
}

export function referenceKindPresentation(
    referenceKinds: ReferenceKindConfig[],
    kind: ReferenceKind,
    options: ReferenceKindPresentationOptions = {},
): ReferenceKindPresentation {
    const iconClassName = options.iconClassName ?? 'h-4 w-4'
    return {
        kind,
        label: referenceKindLabel(referenceKinds, kind),
        description: referenceKindDescription(kind),
        tone: referenceKindTone(kind),
        icon: referenceKindIcon(referenceKinds, kind, iconClassName),
    }
}

export function referenceKindIcon(
    referenceKinds: ReferenceKindConfig[],
    kind: ReferenceKind,
    fallbackClassName = 'h-4 w-4',
): ReactNode {
    return referenceKinds.find((cfg) => cfg.kind === kind)?.icon ?? referenceKindFallbackIcon(kind, fallbackClassName)
}

export function referenceKindFallbackIcon(kind: ReferenceKind, className = 'h-4 w-4'): ReactNode {
    switch (kind) {
        case 'codeset':
            return <Code2 className={className} />
        case 'diagram_set':
            return <GitBranch className={className} />
        case 'document':
            return <BookOpen className={className} />
        case 'writing_paradigm':
            return <PenTool className={className} />
        case 'diagram_paradigm':
            return <Sparkles className={className} />
        case 'file':
            return <FileText className={className} />
        case 'symbol':
            return <Layers3 className={className} />
        case 'paradigm':
            return <Sparkles className={className} />
        case 'asset':
            return <Package className={className} />
        default:
            return <AtSign className={className} />
    }
}

export function candidateSubtitle(item: CandidateItem): string | undefined {
    const meta = item.meta
    if (!meta) return undefined
    if (meta.sub != null && meta.sub !== '') return String(meta.sub)
    if (meta.engine != null && meta.engine !== '') return String(meta.engine)
    if (Array.isArray(meta.tags) && meta.tags.length > 0) return meta.tags.slice(0, 3).join(' · ')
    return undefined
}

export function isRenderableDiagramEngine(engine: unknown): engine is GraphEngine {
    return typeof engine === 'string' && RENDERABLE_DIAGRAM_ENGINES.has(engine)
}
