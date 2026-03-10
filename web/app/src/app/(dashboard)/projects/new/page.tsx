'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { ArrowLeft, CircleHelp, Globe, Lock, Sparkles } from 'lucide-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useI18n } from '@/lib/i18n'

export default function NewProjectPage() {
    const { t } = useI18n()
    const router = useRouter()
    const queryClient = useQueryClient()
    const [name, setName] = useState('')
    const [description, setDescription] = useState('')
    const [visibility, setVisibility] = useState<'private' | 'public'>('private')
    const [sourceType, setSourceType] = useState<'zip_upload' | 'git_url'>('zip_upload')
    const [language, setLanguage] = useState('go')
    const [error, setError] = useState('')

    const createMutation = useMutation({
        mutationFn: () =>
            api.projects.create({
                name,
                description,
                visibility,
                source_type: sourceType,
                language,
            }),
        onSuccess: (project) => {
            queryClient.invalidateQueries({ queryKey: ['projects'] })
            router.push(`/projects/${project.id}`)
        },
        onError: (err) => {
            if (err instanceof ApiError) {
                setError(err.message)
            } else {
                setError(t('newProject.errorFallback'))
            }
        },
    })

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        setError('')
        createMutation.mutate()
    }

    return (
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col">
            <div className="mb-4">
                <Link
                    href="/projects"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.09em] text-slate-500 hover:text-slate-700"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {t('common.backToProjects')}
                </Link>
            </div>

            <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
                <Card>
                    <CardHeader>
                        <p className="app-kicker">{t('newProject.kicker')}</p>
                        <CardTitle>{t('newProject.title')}</CardTitle>
                        <CardDescription>{t('newProject.description')}</CardDescription>
                    </CardHeader>
                    <form onSubmit={handleSubmit}>
                        <CardContent className="space-y-5">
                            {error && (
                                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                                    {error}
                                </div>
                            )}

                            <Input
                                label={t('newProject.name')}
                                placeholder={t('newProject.namePlaceholder')}
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                required
                            />

                            <div>
                                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                                    {t('newProject.descLabel')}
                                </label>
                                <textarea
                                    className="min-h-[104px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-primary-600 focus:ring-2 focus:ring-primary-200"
                                    placeholder={t('newProject.descPlaceholder')}
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                />
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{t('newProject.visibility')}</p>
                                    <div className="space-y-2">
                                        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm">
                                            <input
                                                type="radio"
                                                name="visibility"
                                                value="private"
                                                checked={visibility === 'private'}
                                                onChange={(e) => setVisibility(e.target.value as 'private')}
                                                className="h-4 w-4"
                                            />
                                            <Lock className="h-4 w-4 text-slate-500" />
                                            {t('newProject.private')}
                                        </label>
                                        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm">
                                            <input
                                                type="radio"
                                                name="visibility"
                                                value="public"
                                                checked={visibility === 'public'}
                                                onChange={(e) => setVisibility(e.target.value as 'public')}
                                                className="h-4 w-4"
                                            />
                                            <Globe className="h-4 w-4 text-slate-500" />
                                            {t('newProject.public')}
                                        </label>
                                    </div>
                                </div>

                                <div>
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{t('newProject.sourceType')}</p>
                                    <select
                                        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-200"
                                        value={sourceType}
                                        onChange={(e) => setSourceType(e.target.value as 'zip_upload')}
                                    >
                                        <option value="zip_upload">{t('newProject.zipUpload')}</option>
                                        <option value="git_url">{t('newProject.gitPlanned')}</option>
                                    </select>

                                    <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{t('newProject.primaryLanguage')}</p>
                                    <select
                                        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-200"
                                        value={language}
                                        onChange={(e) => setLanguage(e.target.value)}
                                    >
                                        <option value="go">Go</option>
                                        <option value="java">Java</option>
                                        <option value="rust">Rust</option>
                                        <option value="python">Python</option>
                                        <option value="cpp">C++</option>
                                        <option value="c">C</option>
                                    </select>
                                </div>
                            </div>

                            <div className="flex flex-wrap justify-end gap-2 pt-2">
                                <Link href="/projects">
                                    <Button type="button" variant="outline">
                                        {t('common.cancel')}
                                    </Button>
                                </Link>
                                <Button type="submit" isLoading={createMutation.isPending}>
                                    {t('newProject.create')}
                                </Button>
                            </div>
                        </CardContent>
                    </form>
                </Card>

                <Card className="h-fit border-slate-300 bg-slate-50">
                    <CardHeader>
                        <CardTitle className="text-base">{t('newProject.configNotes')}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm text-slate-700">
                        <div className="rounded-xl border border-slate-200 bg-white p-3">
                            <p className="font-semibold text-slate-900">{t('newProject.note.upload.title')}</p>
                            <p className="mt-1">{t('newProject.note.upload.desc')}</p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-3">
                            <p className="font-semibold text-slate-900">{t('newProject.note.language.title')}</p>
                            <p className="mt-1">{t('newProject.note.language.desc')}</p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-3">
                            <p className="font-semibold text-slate-900">{t('newProject.note.visibility.title')}</p>
                            <p className="mt-1">{t('newProject.note.visibility.desc')}</p>
                        </div>
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                            <CircleHelp className="h-3.5 w-3.5" />
                            {t('newProject.editLater')}
                        </div>
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-2.5 py-1 text-xs font-semibold text-primary-800">
                            <Sparkles className="h-3.5 w-3.5" />
                            {t('newProject.recommended')}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
