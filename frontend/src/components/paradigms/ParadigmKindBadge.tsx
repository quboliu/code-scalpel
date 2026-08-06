'use client'

import { FileText, FolderGit2, Shapes, Table2, type LucideIcon } from 'lucide-react'

import type { ParadigmTargetKind } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export const PARADIGM_KIND_ICONS: Record<ParadigmTargetKind, LucideIcon> = {
    codeset: FolderGit2,
    document: FileText,
    diagram: Shapes,
    table: Table2,
}

/** 资产类型徽章：ghost 灰 + 类型图标，与出身徽章（彩点白底）视觉分家。 */
export function ParadigmKindBadge({
    kind,
    className,
}: {
    kind: ParadigmTargetKind
    className?: string
}) {
    const { t } = useI18n()
    const Icon = PARADIGM_KIND_ICONS[kind]

    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-md bg-gray-100/80 px-1.5 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-gray-800/80 dark:text-gray-300',
                className,
            )}
        >
            <Icon className="h-3 w-3" />
            {t(`paradigms.targetKind.${kind}`)}
        </span>
    )
}
