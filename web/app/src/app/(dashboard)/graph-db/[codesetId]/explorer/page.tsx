'use client'

import { useParams } from 'next/navigation'
import { useI18n } from '@/lib/i18n'

export default function GraphDbExplorerPage() {
    const { t } = useI18n()
    const params = useParams()
    const codesetId = params.codesetId as string

    return (
        <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('graphDb.explorerDesc')}</p>
            <iframe
                src={`/codesets/${codesetId}/graph`}
                className="h-[calc(100vh-16rem)] w-full rounded-lg border"
                title="Graph Explorer"
            />
        </div>
    )
}
