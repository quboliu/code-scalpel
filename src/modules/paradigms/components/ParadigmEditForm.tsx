'use client'

import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { Paradigm, ParadigmUpdateRequest } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

export function ParadigmEditForm({
    paradigm,
    busy,
    error,
    onCancel,
    onSave,
}: {
    paradigm: Paradigm
    busy: boolean
    error?: string
    onCancel: () => void
    onSave: (request: ParadigmUpdateRequest) => void
}) {
    const { t } = useI18n()
    const [title, setTitle] = useState(paradigm.title)
    const [summary, setSummary] = useState(paradigm.summary)
    const [applicability, setApplicability] = useState(paradigm.applicability)
    const [bodyMarkdown, setBodyMarkdown] = useState(paradigm.body_markdown)

    const submit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        onSave({
            title: title.trim(),
            summary,
            body_markdown: bodyMarkdown,
            applicability,
        })
    }

    return (
        <form aria-label={t('paradigms.detail.editFormLabel')} onSubmit={submit} className="space-y-4">
            {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {error}
                </div>
            ) : null}

            <Input
                label={t('paradigms.fields.title')}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                disabled={busy}
            />
            <Textarea
                label={t('paradigms.fields.summary')}
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                rows={3}
                disabled={busy}
            />
            <Textarea
                label={t('paradigms.fields.applicability')}
                value={applicability}
                onChange={(event) => setApplicability(event.target.value)}
                rows={3}
                disabled={busy}
            />
            <Textarea
                label={t('paradigms.fields.bodyMarkdown')}
                value={bodyMarkdown}
                onChange={(event) => setBodyMarkdown(event.target.value)}
                rows={22}
                disabled={busy}
                className="min-h-[420px] resize-y font-mono text-[13px] leading-6"
            />

            <div className="flex justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
                <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
                    {t('paradigms.actions.cancel')}
                </Button>
                <Button type="submit" isLoading={busy} disabled={!title.trim()}>
                    {t('paradigms.actions.save')}
                </Button>
            </div>
        </form>
    )
}
