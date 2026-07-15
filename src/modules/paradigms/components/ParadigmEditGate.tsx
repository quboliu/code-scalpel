'use client'

import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import type { ParadigmOrigin } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

export function requiresParadigmEditConfirmation(origin: ParadigmOrigin): boolean {
    return origin === 'system'
}

export function ParadigmEditGate({
    origin,
    onBeginEdit,
}: {
    origin: ParadigmOrigin
    onBeginEdit: () => void
}) {
    const { t } = useI18n()
    const [confirmationOpen, setConfirmationOpen] = useState(false)

    const requestEdit = () => {
        if (requiresParadigmEditConfirmation(origin)) {
            setConfirmationOpen(true)
            return
        }
        onBeginEdit()
    }

    const confirmEdit = () => {
        setConfirmationOpen(false)
        onBeginEdit()
    }

    return (
        <>
            <Button type="button" size="sm" variant="outline" onClick={requestEdit}>
                {t('paradigms.actions.edit')}
            </Button>

            <Dialog open={confirmationOpen} onOpenChange={setConfirmationOpen}>
                <DialogContent className="sm:max-w-md" data-testid="paradigm-system-edit-confirmation">
                    <DialogHeader>
                        <DialogTitle>{t('paradigms.detail.systemEditTitle')}</DialogTitle>
                        <DialogDescription>{t('paradigms.detail.systemEditDescription')}</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={() => setConfirmationOpen(false)}>
                            {t('paradigms.actions.cancel')}
                        </Button>
                        <Button type="button" onClick={confirmEdit}>
                            {t('paradigms.detail.systemEditConfirm')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
