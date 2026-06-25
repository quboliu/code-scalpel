'use client'

import { Sparkles } from 'lucide-react'
import { EmptyState } from '@/components/hf/EmptyState'
import { useI18n } from '@/lib/i18n'

export default function WorkbenchCodePlaceholder() {
    const { t } = useI18n()

    return (
        <div className="flex h-full min-h-0 items-center justify-center bg-white p-6">
            <EmptyState
                icon={<Sparkles className="h-10 w-10" />}
                title="Code"
                description={t('workbench.code.placeholder')}
                className="w-full max-w-xl"
            />
        </div>
    )
}
