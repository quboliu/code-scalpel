'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { ChevronRight, CircleHelp, FolderGit2, Globe, Lock, Sparkles } from 'lucide-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select } from '@/components/ui/select'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/lib/i18n'

export default function NewProjectPage() {
    const { t } = useI18n()
    const router = useRouter()
    const queryClient = useQueryClient()
    const [name, setName] = useState('')
    const [description, setDescription] = useState('')
    const [visibility, setVisibility] = useState<'private' | 'public'>('private')
    const [sourceType, setSourceType] = useState<'zip_upload' | 'git_url'>('zip_upload')
    const [sourceUrl, setSourceUrl] = useState('')
    const [language, setLanguage] = useState('go')
    const [error, setError] = useState('')

    const createMutation = useMutation({
        mutationFn: () =>
            api.projects.create({
                name,
                description,
                visibility,
                source_type: sourceType,
                source_url: sourceType === 'git_url' ? sourceUrl.trim() : undefined,
                language,
            }),
        onSuccess: (project) => {
            queryClient.invalidateQueries({ queryKey: ['projects'] })
            router.push(`/codesets/${project.id}`)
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
        <div className="space-y-6">
            <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Link href="/codesets" className="hover:text-foreground transition-colors">
                    {t('common.backToCodesets')}
                </Link>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="text-foreground font-medium">{t('newProject.title')}</span>
            </nav>

            <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
                <Card>
                    <CardHeader>
                        <CardTitle>{t('newProject.title')}</CardTitle>
                        <CardDescription>{t('newProject.description')}</CardDescription>
                    </CardHeader>
                    <form onSubmit={handleSubmit}>
                        <CardContent className="space-y-6">
                            {error && (
                                <div className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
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

                            <Textarea
                                label={t('newProject.descLabel')}
                                placeholder={t('newProject.descPlaceholder')}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                className="min-h-[120px] resize-y"
                            />

                            <div className="grid gap-4 lg:grid-cols-2">
                                <div className="space-y-3">
                                    <p className="text-sm font-medium text-foreground">{t('newProject.visibility')}</p>
                                    <label
                                        className={`block cursor-pointer rounded-lg border p-4 transition-colors ${
                                            visibility === 'private'
                                                ? 'border-primary bg-primary/5'
                                                : 'border-input hover:bg-accent/50'
                                        }`}
                                    >
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="radio"
                                                name="visibility"
                                                value="private"
                                                checked={visibility === 'private'}
                                                onChange={(e) => setVisibility(e.target.value as 'private')}
                                                className="mt-0.5 h-4 w-4 accent-primary"
                                            />
                                            <div>
                                                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                                                    <Lock className="h-4 w-4 text-muted-foreground" />
                                                    {t('newProject.private')}
                                                </p>
                                                <p className="mt-1 text-sm text-muted-foreground">{t('newProject.note.visibility.desc')}</p>
                                            </div>
                                        </div>
                                    </label>
                                    <label
                                        className={`block cursor-pointer rounded-lg border p-4 transition-colors ${
                                            visibility === 'public'
                                                ? 'border-primary bg-primary/5'
                                                : 'border-input hover:bg-accent/50'
                                        }`}
                                    >
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="radio"
                                                name="visibility"
                                                value="public"
                                                checked={visibility === 'public'}
                                                onChange={(e) => setVisibility(e.target.value as 'public')}
                                                className="mt-0.5 h-4 w-4 accent-primary"
                                            />
                                            <div>
                                                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                                                    <Globe className="h-4 w-4 text-muted-foreground" />
                                                    {t('newProject.public')}
                                                </p>
                                                <p className="mt-1 text-sm text-muted-foreground">{t('newProject.note.visibility.desc')}</p>
                                            </div>
                                        </div>
                                    </label>
                                </div>

                                <div className="space-y-4">
                                    <Select
                                        label={t('newProject.sourceType')}
                                        value={sourceType}
                                        onChange={(e) => setSourceType(e.target.value as 'zip_upload' | 'git_url')}
                                    >
                                        <option value="zip_upload">{t('newProject.zipUpload')}</option>
                                        <option value="git_url">{t('newProject.gitImport')}</option>
                                    </Select>

                                    {sourceType === 'git_url' && (
                                        <Input
                                            type="url"
                                            label={t('newProject.sourceUrl')}
                                            placeholder={t('newProject.sourceUrlPlaceholder')}
                                            value={sourceUrl}
                                            onChange={(e) => setSourceUrl(e.target.value)}
                                            required
                                        />
                                    )}

                                    <Select
                                        label={t('newProject.primaryLanguage')}
                                        value={language}
                                        onChange={(e) => setLanguage(e.target.value)}
                                    >
                                        <option value="go">Go</option>
                                        <option value="java">Java</option>
                                        <option value="rust">Rust</option>
                                        <option value="python">Python</option>
                                        <option value="cpp">C++</option>
                                        <option value="c">C</option>
                                    </Select>
                                </div>
                            </div>

                            <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                                <Link href="/codesets">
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

                <div className="space-y-4">
                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base">{t('newProject.configNotes')}</CardTitle>
                            <CardDescription>{t('newProject.editLater')}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div className="rounded-md bg-muted p-3">
                                <p className="text-sm font-medium text-foreground">{t('newProject.note.upload.title')}</p>
                                <p className="mt-1 text-sm text-muted-foreground">{t('newProject.note.upload.desc')}</p>
                            </div>
                            <div className="rounded-md border p-3">
                                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                                    <FolderGit2 className="h-4 w-4 text-muted-foreground" />
                                    {t('newProject.note.git.title')}
                                </p>
                                <p className="mt-1 text-sm text-muted-foreground">{t('newProject.note.git.desc')}</p>
                            </div>
                            <div className="rounded-md border p-3">
                                <p className="text-sm font-medium text-foreground">{t('newProject.note.language.title')}</p>
                                <p className="mt-1 text-sm text-muted-foreground">{t('newProject.note.language.desc')}</p>
                            </div>
                            <div className="rounded-md border p-3">
                                <p className="text-sm font-medium text-foreground">{t('newProject.note.visibility.title')}</p>
                                <p className="mt-1 text-sm text-muted-foreground">{t('newProject.note.visibility.desc')}</p>
                            </div>
                            <div className="flex items-center gap-2 pt-1">
                                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                    <CircleHelp className="h-3.5 w-3.5" />
                                    {t('newProject.editLater')}
                                </span>
                            </div>
                            <Badge variant="secondary" className="gap-1">
                                <Sparkles className="h-3 w-3" />
                                {t('newProject.recommended')}
                            </Badge>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    )
}
