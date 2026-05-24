'use client'

import { Sparkles } from 'lucide-react'
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card'
import { useI18n } from '@/lib/i18n'

export default function WorkbenchCodePlaceholder() {
    const { t } = useI18n()

    return (
        <div className="flex h-full min-h-0 items-center justify-center p-6">
            <Card className="w-full max-w-xl">
                <CardContent className="space-y-3 py-6">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-muted/70">
                        <Sparkles className="h-5 w-5 text-emerald-600" />
                    </div>
                    <CardTitle>Code</CardTitle>
                    <CardDescription>{t('workbench.code.placeholder')}</CardDescription>
                </CardContent>
            </Card>
        </div>
    )
}
