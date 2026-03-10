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
        <div className="app-page">
            <div className="mb-4">
                <Link
                    href="/projects"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 hover:text-slate-700"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {t('common.backToProjects')}
                </Link>
            </div>

            <div className="grid gap-4 xl:grid-cols-[1.18fr_0.82fr]">
                <Card className="overflow-hidden">
                    <CardHeader>
                        <p className="app-kicker">{t('newProject.kicker')}</p>
                        <CardTitle className="text-[2rem]">{t('newProject.title')}</CardTitle>
                        <CardDescription>{t('newProject.description')}</CardDescription>
                    </CardHeader>
                    <form onSubmit={handleSubmit}>
                        <CardContent className="space-y-6">
                            {error && (
                                <div className="rounded-[20px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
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
                                <label className="app-field-label">{t('newProject.descLabel')}</label>
                                <textarea
                                    className="app-input-base min-h-[128px] resize-y"
                                    placeholder={t('newProject.descPlaceholder')}
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                />
                            </div>

                            <div className="grid gap-4 lg:grid-cols-2">
                                <div className="space-y-3">
                                    <p className="app-field-label">{t('newProject.visibility')}</p>
                                    <label className={`block rounded-[24px] border p-4 transition ${visibility === 'private' ? 'border-[rgba(157,99,40,0.3)] bg-[rgba(243,229,211,0.42)]' : 'border-[rgba(148,121,92,0.18)] bg-white/78'}`}>
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="radio"
                                                name="visibility"
                                                value="private"
                                                checked={visibility === 'private'}
                                                onChange={(e) => setVisibility(e.target.value as 'private')}
                                                className="mt-1 h-4 w-4"
                                            />
                                            <div>
                                                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                                                    <Lock className="h-4 w-4 text-[var(--primary)]" />
                                                    {t('newProject.private')}
                                                </p>
                                                <p className="mt-2 text-sm leading-6 text-slate-600">{t('newProject.note.visibility.desc')}</p>
                                            </div>
                                        </div>
                                    </label>
                                    <label className={`block rounded-[24px] border p-4 transition ${visibility === 'public' ? 'border-[rgba(157,99,40,0.3)] bg-[rgba(243,229,211,0.42)]' : 'border-[rgba(148,121,92,0.18)] bg-white/78'}`}>
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="radio"
                                                name="visibility"
                                                value="public"
                                                checked={visibility === 'public'}
                                                onChange={(e) => setVisibility(e.target.value as 'public')}
                                                className="mt-1 h-4 w-4"
                                            />
                                            <div>
                                                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                                                    <Globe className="h-4 w-4 text-[var(--primary)]" />
                                                    {t('newProject.public')}
                                                </p>
                                                <p className="mt-2 text-sm leading-6 text-slate-600">{t('newProject.note.upload.desc')}</p>
                                            </div>
                                        </div>
                                    </label>
                                </div>

                                <div className="space-y-4">
                                    <div>
                                        <label className="app-field-label">{t('newProject.sourceType')}</label>
                                        <select
                                            className="app-input-base h-12"
                                            value={sourceType}
                                            onChange={(e) => setSourceType(e.target.value as 'zip_upload')}
                                        >
                                            <option value="zip_upload">{t('newProject.zipUpload')}</option>
                                            <option value="git_url">{t('newProject.gitPlanned')}</option>
                                        </select>
                                    </div>

                                    <div>
                                        <label className="app-field-label">{t('newProject.primaryLanguage')}</label>
                                        <select
                                            className="app-input-base h-12"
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

                <Card className="h-fit">
                    <CardHeader>
                        <CardTitle className="text-base">{t('newProject.configNotes')}</CardTitle>
                        <CardDescription>{t('newProject.editLater')}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm text-slate-700">
                        <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(243,229,211,0.32)] p-4">
                            <p className="font-semibold text-slate-900">{t('newProject.note.upload.title')}</p>
                            <p className="mt-2 leading-6">{t('newProject.note.upload.desc')}</p>
                        </div>
                        <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-white/82 p-4">
                            <p className="font-semibold text-slate-900">{t('newProject.note.language.title')}</p>
                            <p className="mt-2 leading-6">{t('newProject.note.language.desc')}</p>
                        </div>
                        <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-white/82 p-4">
                            <p className="font-semibold text-slate-900">{t('newProject.note.visibility.title')}</p>
                            <p className="mt-2 leading-6">{t('newProject.note.visibility.desc')}</p>
                        </div>
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                            <CircleHelp className="h-3.5 w-3.5" />
                            {t('newProject.editLater')}
                        </div>
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-3 py-1.5 text-xs font-semibold text-primary-800">
                            <Sparkles className="h-3.5 w-3.5" />
                            {t('newProject.recommended')}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
