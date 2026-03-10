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
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col">
            <div className="mb-4">
                <Link
                    href={`/projects/${projectId}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.09em] text-slate-500 hover:text-slate-700"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {t('common.backToProject')}
                </Link>
            </div>

            <Card>
                <CardHeader>
                    <p className="app-kicker">{t('upload.kicker')}</p>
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
                                className="w-full rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-10 text-center transition hover:border-primary-400 hover:bg-primary-50"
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
                                    <div className="inline-flex items-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3">
                                        <FileArchive className="h-6 w-6 text-primary-700" />
                                        <span className="text-left">
                                            <span className="block text-sm font-bold text-slate-900">{file.name}</span>
                                            <span className="block text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                                        </span>
                                    </div>
                                ) : (
                                    <>
                                        <UploadCloud className="mx-auto h-10 w-10 text-slate-500" />
                                        <p className="mt-2 text-sm font-semibold text-slate-700">{t('upload.chooseZip')}</p>
                                        <p className="mt-1 text-xs text-slate-500">{t('upload.maxSize')}</p>
                                    </>
                                )}
                            </button>

                            {errorMessage && (
                                <div className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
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
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center">
                            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-b-2 border-primary-600" />
                            <p className="mt-3 text-lg font-bold text-slate-900">
                                {step === 'uploading' ? t('upload.uploading') : t('upload.confirming')}
                            </p>
                            <p className="mt-1 text-sm text-slate-600">{t('upload.keepOpen')}</p>
                            <div className="mx-auto mt-4 h-2 max-w-lg rounded-full bg-slate-200">
                                <div
                                    className="h-2 rounded-full bg-primary-600 transition-all duration-500"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                            <p className="mt-2 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{t('upload.completePercent', { progress })}</p>
                        </div>
                    )}

                    {step === 'success' && (
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center">
                            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-700" />
                            <p className="mt-3 text-lg font-bold text-slate-900">{t('upload.success')}</p>
                            <p className="mt-1 text-sm text-slate-600">{t('upload.successHint')}</p>
                            <div className="mt-4 flex flex-wrap justify-center gap-2">
                                <Button variant="outline" onClick={handleReset}>{t('upload.uploadAnother')}</Button>
                                <Button onClick={() => router.push(`/projects/${projectId}`)}>{t('common.backToProject')}</Button>
                            </div>
                        </div>
                    )}

                    {step === 'error' && (
                        <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
                            <AlertTriangle className="mx-auto h-12 w-12 text-red-700" />
                            <p className="mt-3 text-lg font-bold text-slate-900">{t('upload.uploadFailed')}</p>
                            <p className="mt-1 text-sm font-semibold text-red-700">{errorMessage}</p>
                            <Button variant="outline" onClick={handleReset} className="mt-4">
                                {t('common.retry')}
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
