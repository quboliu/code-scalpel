'use client'

import { useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { AlertTriangle, CheckCircle2, ChevronRight, FileArchive, UploadCloud } from 'lucide-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useI18n } from '@/lib/i18n'

type UploadStep = 'select' | 'uploading' | 'confirming' | 'success' | 'error'

export default function UploadPage() {
    const { t } = useI18n()
    const params = useParams()
    const router = useRouter()
    const queryClient = useQueryClient()
    const projectId = params.id as string
    const fileInputRef = useRef<HTMLInputElement>(null)

    const [file, setFile] = useState<File | null>(null)
    const [step, setStep] = useState<UploadStep>('select')
    const [progress, setProgress] = useState(0)
    const [errorMessage, setErrorMessage] = useState('')

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const uploadMutation = useMutation({
        mutationFn: async (selectedFile: File) => {
            setStep('uploading')
            setProgress(10)

            const { upload_url, object_key } = await api.upload.getUrl(projectId)
            setProgress(35)

            await api.upload.uploadToS3(upload_url, selectedFile)
            setProgress(78)

            setStep('confirming')
            await api.upload.confirm(projectId, object_key)
            setProgress(100)

            return object_key
        },
        onSuccess: () => {
            setStep('success')
            queryClient.invalidateQueries({ queryKey: ['project', projectId] })
        },
        onError: (err) => {
            setStep('error')
            if (err instanceof ApiError) {
                setErrorMessage(err.message)
            } else {
                setErrorMessage(t('upload.errorFallback'))
            }
        },
    })

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0]
        if (!selectedFile) return

        if (!selectedFile.name.endsWith('.zip')) {
            setErrorMessage(t('upload.selectZipError'))
            return
        }

        if (selectedFile.size > 100 * 1024 * 1024) {
            setErrorMessage(t('upload.sizeError'))
            return
        }

        setFile(selectedFile)
        setErrorMessage('')
    }

    const handleUpload = () => {
        if (file) {
            uploadMutation.mutate(file)
        }
    }

    const handleReset = () => {
        setFile(null)
        setStep('select')
        setProgress(0)
        setErrorMessage('')
        if (fileInputRef.current) {
            fileInputRef.current.value = ''
        }
    }

    return (
        <div className="mx-auto max-w-5xl px-4 py-6">
            <nav className="mb-6 flex items-center gap-1.5 text-sm text-muted-foreground">
                <Link href={`/codesets/${projectId}`} className="hover:text-foreground transition-colors">
                    {project?.name || projectId}
                </Link>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="text-foreground font-medium">{t('upload.title')}</span>
            </nav>

            <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
                <Card>
                    <CardHeader>
                        <CardTitle>{t('upload.title')}</CardTitle>
                        <CardDescription>
                            {t('upload.projectLine', { project: project?.name || projectId, language: project?.language || t('common.notAvailable') })}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {step === 'select' && (
                            <div className="space-y-4">
                                <button
                                    type="button"
                                    className="w-full rounded-lg border-2 border-dashed border-border bg-muted/30 p-10 text-center transition-colors hover:border-primary/40 hover:bg-muted/50"
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept=".zip"
                                        className="hidden"
                                        onChange={handleFileSelect}
                                    />
                                    {file ? (
                                        <div className="inline-flex items-center gap-3 rounded-lg border bg-card px-4 py-3">
                                            <FileArchive className="h-5 w-5 text-primary" />
                                            <span className="text-left">
                                                <span className="block text-sm font-medium text-foreground">{file.name}</span>
                                                <span className="block text-xs text-muted-foreground">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                                            </span>
                                        </div>
                                    ) : (
                                        <>
                                            <UploadCloud className="mx-auto h-10 w-10 text-muted-foreground" />
                                            <p className="mt-3 text-sm font-medium text-foreground">{t('upload.chooseZip')}</p>
                                            <p className="mt-1 text-xs text-muted-foreground">{t('upload.maxSize')}</p>
                                        </>
                                    )}
                                </button>

                                {errorMessage && (
                                    <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                                        <AlertTriangle className="h-4 w-4 shrink-0" />
                                        {errorMessage}
                                    </div>
                                )}

                                <div className="flex justify-end gap-2">
                                    <Link href={`/codesets/${projectId}`}>
                                        <Button variant="outline">{t('common.cancel')}</Button>
                                    </Link>
                                    <Button onClick={handleUpload} disabled={!file}>
                                        {t('upload.startUpload')}
                                    </Button>
                                </div>
                            </div>
                        )}

                        {(step === 'uploading' || step === 'confirming') && (
                            <div className="rounded-lg border bg-muted/30 p-8 text-center">
                                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/20 border-t-primary" />
                                <p className="mt-4 text-lg font-semibold text-foreground">
                                    {step === 'uploading' ? t('upload.uploading') : t('upload.confirming')}
                                </p>
                                <p className="mt-1 text-sm text-muted-foreground">{t('upload.keepOpen')}</p>
                                <div className="mx-auto mt-5 h-1.5 max-w-md rounded-full bg-muted">
                                    <div
                                        className="h-1.5 rounded-full bg-primary transition-all duration-500"
                                        style={{ width: `${progress}%` }}
                                    />
                                </div>
                                <p className="mt-3 text-xs font-medium text-muted-foreground">{t('upload.completePercent', { progress })}</p>
                            </div>
                        )}

                        {step === 'success' && (
                            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-8 text-center dark:border-emerald-800 dark:bg-emerald-950/30">
                                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                                <p className="mt-4 text-lg font-semibold text-foreground">{t('upload.success')}</p>
                                <p className="mt-1 text-sm text-muted-foreground">{t('upload.successHint')}</p>
                                <div className="mt-5 flex justify-center gap-2">
                                    <Button variant="outline" onClick={handleReset}>{t('upload.uploadAnother')}</Button>
                                    <Button onClick={() => router.push(`/codesets/${projectId}`)}>{t('common.backToCodeset')}</Button>
                                </div>
                            </div>
                        )}

                        {step === 'error' && (
                            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-8 text-center">
                                <AlertTriangle className="mx-auto h-10 w-10 text-destructive" />
                                <p className="mt-4 text-lg font-semibold text-foreground">{t('upload.uploadFailed')}</p>
                                <p className="mt-1 text-sm text-destructive">{errorMessage}</p>
                                <Button variant="outline" onClick={handleReset} className="mt-5">
                                    {t('common.retry')}
                                </Button>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <div className="space-y-4">
                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="text-sm">{t('upload.kicker')}</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div className="rounded-lg border bg-muted/40 p-3">
                                <p className="text-sm font-medium text-foreground">{t('upload.chooseZip')}</p>
                                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('upload.maxSize')}</p>
                            </div>
                            <div className="rounded-lg border bg-card p-3">
                                <p className="text-sm font-medium text-foreground">{t('upload.confirming')}</p>
                                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('upload.successHint')}</p>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    )
}
