import { getContributions } from '@/platform/modules/extensions'
import { getLucideIcon, type LucideIconComponent } from '@/platform/modules/lucide-icon'
import type { TaskKindContribution } from '@/platform/modules/types'
import { TASK_KINDS, type TaskKind } from './types'

type Translate = (key: string, vars?: Record<string, string | number>) => string

export type TaskKindMeta = TaskKindContribution & {
    kind: TaskKind
    icon: LucideIconComponent
}

const TASK_KIND_SET = new Set<string>(TASK_KINDS)

export function getTaskKindContributions(): TaskKindContribution[] {
    return getContributions('task.kind')
}

export function isUnifiedTaskKind(kind: string | null | undefined): kind is TaskKind {
    return typeof kind === 'string' && TASK_KIND_SET.has(kind)
}

export function isVisibleTaskKind(kind: string | null | undefined): kind is TaskKind {
    return getVisibleTaskKindMetas().some((meta) => meta.kind === kind)
}

export function getVisibleTaskKindMetas(): TaskKindMeta[] {
    const seen = new Set<TaskKind>()
    const metas: TaskKindMeta[] = []

    for (const contribution of getTaskKindContributions()) {
        const kind = contribution.kind
        if (!isUnifiedTaskKind(kind) || contribution.visible === false) continue
        if (seen.has(kind)) continue
        seen.add(kind)
        metas.push(toTaskKindMeta({ ...contribution, kind }))
    }

    return metas
}

export function getTaskKindCardMetas(): TaskKindMeta[] {
    return getVisibleTaskKindMetas().filter((meta) => meta.showInTaskTypeCards)
}

export function getTaskKindMeta(kind: TaskKind): TaskKindMeta {
    return getVisibleTaskKindMetas().find((meta) => meta.kind === kind) ?? fallbackTaskKindMeta(kind)
}

export function taskKindLabel(kind: TaskKind, t: Translate): string {
    const meta = getTaskKindMeta(kind)
    const translated = t(meta.labelKey)
    return translated === meta.labelKey ? kind : translated
}

export function taskKindDescription(kind: TaskKind, t: Translate): string {
    const meta = getTaskKindMeta(kind)
    const translated = t(meta.descriptionKey)
    return translated === meta.descriptionKey ? kind : translated
}

function toTaskKindMeta(contribution: TaskKindContribution & { kind: TaskKind }): TaskKindMeta {
    return {
        ...contribution,
        icon: getLucideIcon(contribution.iconName),
    }
}

function fallbackTaskKindMeta(kind: TaskKind): TaskKindMeta {
    const iconName = 'layout-grid'
    return {
        kind,
        labelKey: kind,
        descriptionKey: kind,
        order: Number.MAX_SAFE_INTEGER,
        iconName,
        badgeToneClassName: 'bg-muted text-muted-foreground',
        dotClassName: 'bg-neutral-400',
        cardIconClassName: 'border-neutral-100 bg-neutral-50 text-neutral-700',
        showInTaskTypeCards: false,
        icon: getLucideIcon(iconName),
    }
}
