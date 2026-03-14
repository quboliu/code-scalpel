'use client'

import { useParams } from 'next/navigation'
import { useI18n } from '@/lib/i18n'

export default function GraphDbCatalogPage() {
    const { t } = useI18n()
    const params = useParams()
    const codesetId = params.codesetId as string

    return (
        <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('graphDb.catalogDesc')}</p>
            <iframe
                src={`/codesets/${codesetId}/graph/catalog`}
                className="h-[calc(100vh-16rem)] w-full rounded-lg border"
                title="Entity Catalog"
            />
        </div>
    )
}
