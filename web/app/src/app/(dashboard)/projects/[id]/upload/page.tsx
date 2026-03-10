'use client'

import { useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { ArrowLeft, AlertTriangle, CheckCircle2, FileArchive, UploadCloud } from 'lucide-react'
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
        <div className="app-page">
            <div className="mb-4">
                <Link
                    href={`/projects/${projectId}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 hover:text-slate-700"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {t('common.backToProject')}
                </Link>
            </div>

            <div className="grid gap-4 xl:grid-cols-[1.12fr_0.88fr]">
                <Card>
                    <CardHeader>
                        <p className="app-kicker">{t('upload.kicker')}</p>
                        <CardTitle className="text-[2rem]">{t('upload.title')}</CardTitle>
                        <CardDescription>
                            {t('upload.projectLine', { project: project?.name || projectId, language: project?.language || t('common.notAvailable') })}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {step === 'select' && (
                            <div className="space-y-4">
                                <button
                                    type="button"
                                    className="w-full rounded-[30px] border border-dashed border-[rgba(148,121,92,0.28)] bg-[linear-gradient(180deg,rgba(255,255,255,0.72),rgba(243,229,211,0.3))] p-10 text-center transition hover:border-[rgba(157,99,40,0.4)] hover:bg-[rgba(243,229,211,0.28)]"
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
                                        <div className="inline-flex items-center gap-3 rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-white/84 px-5 py-4">
                                            <FileArchive className="h-6 w-6 text-[var(--primary)]" />
                                            <span className="text-left">
                                                <span className="block text-sm font-bold text-slate-900">{file.name}</span>
                                                <span className="block text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                                            </span>
                                        </div>
                                    ) : (
                                        <>
                                            <UploadCloud className="mx-auto h-10 w-10 text-slate-500" />
                                            <p className="mt-3 text-sm font-semibold text-slate-700">{t('upload.chooseZip')}</p>
                                            <p className="mt-1 text-xs text-slate-500">{t('upload.maxSize')}</p>
                                        </>
                                    )}
                                </button>

                                {errorMessage && (
                                    <div className="inline-flex items-center gap-1.5 rounded-[18px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                                        <AlertTriangle className="h-4 w-4" />
                                        {errorMessage}
                                    </div>
                                )}

                                <div className="flex flex-wrap justify-end gap-2">
                                    <Link href={`/projects/${projectId}`}>
                                        <Button variant="outline">{t('common.cancel')}</Button>
                                    </Link>
                                    <Button onClick={handleUpload} disabled={!file}>
                                        {t('upload.startUpload')}
                                    </Button>
                                </div>
                            </div>
                        )}

                        {(step === 'uploading' || step === 'confirming') && (
                            <div className="rounded-[28px] border border-[rgba(148,121,92,0.18)] bg-[rgba(243,229,211,0.28)] p-8 text-center">
                                <div className="mx-auto h-10 w-10 animate-spin rounded-full border-b-2 border-primary-600" />
                                <p className="mt-4 text-2xl font-bold tracking-[-0.04em] text-slate-900">
                                    {step === 'uploading' ? t('upload.uploading') : t('upload.confirming')}
                                </p>
                                <p className="mt-2 text-sm text-slate-600">{t('upload.keepOpen')}</p>
                                <div className="mx-auto mt-5 h-2 max-w-lg rounded-full bg-white/80">
                                    <div
                                        className="h-2 rounded-full bg-slate-950 transition-all duration-500"
                                        style={{ width: `${progress}%` }}
                                    />
                                </div>
                                <p className="mt-3 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{t('upload.completePercent', { progress })}</p>
                            </div>
                        )}

                        {step === 'success' && (
                            <div className="rounded-[28px] border border-emerald-200 bg-emerald-50 p-8 text-center">
                                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-700" />
                                <p className="mt-4 text-2xl font-bold tracking-[-0.04em] text-slate-900">{t('upload.success')}</p>
                                <p className="mt-2 text-sm text-slate-600">{t('upload.successHint')}</p>
                                <div className="mt-5 flex flex-wrap justify-center gap-2">
                                    <Button variant="outline" onClick={handleReset}>{t('upload.uploadAnother')}</Button>
                                    <Button onClick={() => router.push(`/projects/${projectId}`)}>{t('common.backToProject')}</Button>
                                </div>
                            </div>
                        )}

                        {step === 'error' && (
                            <div className="rounded-[28px] border border-red-200 bg-red-50 p-8 text-center">
                                <AlertTriangle className="mx-auto h-12 w-12 text-red-700" />
                                <p className="mt-4 text-2xl font-bold tracking-[-0.04em] text-slate-900">{t('upload.uploadFailed')}</p>
                                <p className="mt-2 text-sm font-semibold text-red-700">{errorMessage}</p>
                                <Button variant="outline" onClick={handleReset} className="mt-5">
                                    {t('common.retry')}
                                </Button>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <Card className="h-fit">
                    <CardHeader>
                        <CardTitle className="text-base">{t('upload.kicker')}</CardTitle>
                        <CardDescription>{t('upload.keepOpen')}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(243,229,211,0.32)] p-4">
                            <p className="text-sm font-semibold text-slate-900">{t('upload.chooseZip')}</p>
                            <p className="mt-2 text-sm leading-6 text-slate-600">{t('upload.maxSize')}</p>
                        </div>
                        <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-white/82 p-4">
                            <p className="text-sm font-semibold text-slate-900">{t('upload.confirming')}</p>
                            <p className="mt-2 text-sm leading-6 text-slate-600">{t('upload.successHint')}</p>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
