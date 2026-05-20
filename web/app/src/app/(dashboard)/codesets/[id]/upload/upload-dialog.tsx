'use client'

// task 202605201047-codeset-upload-into-overview:
// 将原独立上传页 /codesets/[id]/upload 的完整上传能力收进概览页弹窗。
// 上传调用链与业务规则保持不变（.zip、≤100MB、getUrl → uploadToS3 → confirm）。

import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, FileArchive, UploadCloud } from 'lucide-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { useI18n } from '@/lib/i18n'

type UploadStep = 'select' | 'uploading' | 'confirming' | 'success' | 'error'

type UploadDialogProps = {
    projectId: string
    open: boolean
    onOpenChange: (open: boolean) => void
}

export function UploadDialog({ projectId, open, onOpenChange }: UploadDialogProps) {
    const { t } = useI18n()
    const queryClient = useQueryClient()
    const fileInputRef = useRef<HTMLInputElement>(null)

    const [file, setFile] = useState<File | null>(null)
    const [step, setStep] = useState<UploadStep>('select')
    const [progress, setProgress] = useState(0)
    const [errorMessage, setErrorMessage] = useState('')

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
        enabled: open,
    })

    // 上传中（uploading / confirming）禁止关闭弹窗，避免中断 mutation。
    const isBusy = step === 'uploading' || step === 'confirming'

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
            // 收进概览页后顺带刷新任务列表，使概览统计/时间线即时更新。
            queryClient.invalidateQueries({ queryKey: ['project', projectId] })
            queryClient.invalidateQueries({ queryKey: ['jobs', projectId] })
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

    const handleReset = () => {
        setFile(null)
        setStep('select')
        setProgress(0)
        setErrorMessage('')
        if (fileInputRef.current) {
            fileInputRef.current.value = ''
        }
    }

    // 弹窗关闭后重置内部状态，保证下次打开从干净的 select 态开始。
    useEffect(() => {
        if (!open) {
            handleReset()
        }
    }, [open])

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

    const handleOpenChange = (next: boolean) => {
        // 上传过程中拦截关闭请求。
        if (isBusy) return
        onOpenChange(next)
    }

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent
                className="max-w-lg"
                // 上传中禁止点击遮罩 / Esc 关闭。
                onPointerDownOutside={(e) => {
                    if (isBusy) e.preventDefault()
                }}
                onEscapeKeyDown={(e) => {
                    if (isBusy) e.preventDefault()
                }}
                // 上传中隐藏右上角关闭按钮。
                showCloseButton={!isBusy}
            >
                <DialogHeader>
                    <DialogTitle>{t('upload.title')}</DialogTitle>
                    <DialogDescription>
                        {t('upload.projectLine', {
                            project: project?.name || projectId,
                            language: project?.language || t('common.notAvailable'),
                        })}
                    </DialogDescription>
                </DialogHeader>

                {step === 'select' && (
                    <div className="space-y-4">
                        <button
                            type="button"
                            className="w-full rounded-lg border-2 border-dashed border-border bg-muted/30 p-8 text-center transition-colors hover:border-primary/40 hover:bg-muted/50"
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
                            <Button variant="outline" onClick={() => onOpenChange(false)}>
                                {t('common.cancel')}
                            </Button>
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
                            <Button onClick={() => onOpenChange(false)}>{t('common.backToCodeset')}</Button>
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
            </DialogContent>
        </Dialog>
    )
}
