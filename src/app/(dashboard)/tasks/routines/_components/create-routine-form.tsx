'use client'

import { useState, type ReactNode } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
    api,
    type RoutineCreateBody,
    type RoutineHandlerSpec,
    type RoutineKind,
    type RoutineScheduleKind,
} from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/lib/i18n'
import { scheduleExprLabel } from './routines-model'

export function CreateForm({ onDone }: { onDone: () => void }) {
    const { t } = useI18n()
    const [kind, setKind] = useState<RoutineKind>('agentic')
    const [name, setName] = useState('')
    const [prompt, setPrompt] = useState('')
    const [handlerKey, setHandlerKey] = useState('')
    const [scheduleKind, setScheduleKind] = useState<RoutineScheduleKind>('cron')
    const [scheduleExpr, setScheduleExpr] = useState('0 9 * * *')
    const [timezone, setTimezone] = useState('Asia/Singapore')
    const [error, setError] = useState('')

    const { data: handlersData } = useQuery({
        queryKey: ['routine-handlers'],
        queryFn: () => api.routines.handlers(),
    })
    const handlers: RoutineHandlerSpec[] = handlersData?.handlers ?? []

    const create = useMutation({
        mutationFn: (body: RoutineCreateBody) => api.routines.create(body),
        onSuccess: onDone,
        onError: (e: unknown) => setError(e instanceof Error ? e.message : t('tasks.routines.createFailed')),
    })

    const submit = () => {
        setError('')
        if (!name.trim()) return setError(t('tasks.routines.error.nameRequired'))
        const body: RoutineCreateBody = {
            name: name.trim(),
            kind,
            schedule_kind: scheduleKind,
            schedule_expr: scheduleExpr.trim(),
            timezone,
        }
        if (kind === 'agentic') {
            if (!prompt.trim()) return setError(t('tasks.routines.error.promptRequired'))
            body.prompt = prompt.trim()
        } else {
            if (!handlerKey) return setError(t('tasks.routines.error.handlerRequired'))
            body.handler_key = handlerKey
        }
        create.mutate(body)
    }

    return (
        <section className="space-y-3 rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
            <div className="grid gap-3 md:grid-cols-2">
                <Field label={t('tasks.routines.form.name')}>
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('tasks.routines.form.namePlaceholder')} />
                </Field>
                <Field label={t('tasks.routines.form.kind')}>
                    <select
                        className="h-9 w-full rounded-md border border-black/[0.08] bg-white px-2 text-sm outline-none focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                        value={kind}
                        onChange={(e) => setKind(e.target.value as RoutineKind)}
                    >
                        <option value="agentic">{t('tasks.routines.kind.agentic')}</option>
                        <option value="handler">{t('tasks.routines.kind.handler')}</option>
                    </select>
                </Field>
            </div>

            {kind === 'agentic' ? (
                <Field label={t('tasks.routines.form.prompt')}>
                    <textarea
                        className="min-h-[72px] w-full rounded-md border border-black/[0.08] bg-white p-2 text-sm outline-none focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder={t('tasks.routines.form.promptPlaceholder')}
                    />
                </Field>
            ) : (
                <Field label={t('tasks.routines.form.handler')}>
                    <select
                        className="h-9 w-full rounded-md border border-black/[0.08] bg-white px-2 text-sm outline-none focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                        value={handlerKey}
                        onChange={(e) => setHandlerKey(e.target.value)}
                    >
                        <option value="">{t('tasks.routines.form.chooseHandler')}</option>
                        {handlers.map((handler) => (
                            <option key={handler.key} value={handler.key}>
                                {handler.title} ({handler.key})
                            </option>
                        ))}
                    </select>
                </Field>
            )}

            <div className="grid gap-3 md:grid-cols-3">
                <Field label={t('tasks.routines.form.scheduleType')}>
                    <select
                        className="h-9 w-full rounded-md border border-black/[0.08] bg-white px-2 text-sm outline-none focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                        value={scheduleKind}
                        onChange={(e) => setScheduleKind(e.target.value as RoutineScheduleKind)}
                    >
                        <option value="cron">cron</option>
                        <option value="interval">{t('tasks.routines.schedule.interval')}</option>
                        <option value="once">{t('tasks.routines.schedule.once')}</option>
                    </select>
                </Field>
                <Field label={scheduleExprLabel(scheduleKind, t)}>
                    <Input value={scheduleExpr} onChange={(e) => setScheduleExpr(e.target.value)} />
                </Field>
                <Field label={t('tasks.routines.form.timezone')}>
                    <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} />
                </Field>
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
                <Button variant="ghost" onClick={onDone}>{t('common.cancel')}</Button>
                <Button onClick={submit} disabled={create.isPending}>
                    {create.isPending ? t('tasks.routines.form.creating') : t('tasks.routines.form.submit')}
                </Button>
            </div>
            <p className="text-xs leading-5 text-neutral-500">{t('tasks.routines.form.constraints')}</p>
        </section>
    )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <label className="block space-y-1">
            <span className="text-xs font-medium text-neutral-500">{label}</span>
            {children}
        </label>
    )
}
