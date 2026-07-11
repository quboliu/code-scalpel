'use client'

import { useRef, useState, type DragEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileArchive, Loader2, UploadCloud } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Project } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/* 源码包上传引导卡（task 202607110846，Golden Path P0 补链）：
   ZIP 项目创建后 analysis_status='none' 时替代 Profile 空态出现——上传 zip →
   自动触发分析 → 父查询轮询 analysis_status 推进。分析失败时提供重传/重试。 */

export function SourceUploadCard({ project, zh }: { project: Project; zh: boolean }) {
    const queryClient = useQueryClient()
    const inputRef = useRef<HTMLInputElement | null>(null)
    const [dragOver, setDragOver] = useState(false)
    const [error, setError] = useState('')
    const analysisFailed = project.analysis_status === 'failed'

    const uploadMutation = useMutation({
        mutationFn: async (file: File) => {
            await api.projects.uploadSourceArchive(project.id, file)
            return api.jobs.create(project.id, project.language || 'go')
        },
        onSuccess: () => {
            toast.success(zh ? '源码包已上传，分析已开始' : 'Archive uploaded — analysis started')
            queryClient.invalidateQueries({ queryKey: ['project', project.id] })
        },
        onError: (err) => {
            setError(err instanceof Error ? err.message : String(err))
        },
    })

    const pickFile = (file: File | undefined | null) => {
        setError('')
        if (!file) return
        if (!/\.zip$/i.test(file.name)) {
            setError(zh ? '仅支持 .zip 压缩包' : 'Only .zip archives are supported')
            return
        }
        if (file.size > 100 * 1024 * 1024) {
            setError(zh ? '压缩包不能超过 100MB' : 'Archive must be under 100MB')
            return
        }
        uploadMutation.mutate(file)
    }

    const onDrop = (event: DragEvent) => {
        event.preventDefault()
        setDragOver(false)
        pickFile(event.dataTransfer.files?.[0])
    }

    const busy = uploadMutation.isPending
    const analyzing = !busy && project.analysis_status === 'analyzing'

    if (analyzing) {
        return (
            <div className="flex flex-1 items-center justify-center px-6 py-16">
                <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-gray-950">
                    <Loader2 className="mx-auto h-8 w-8 animate-spin text-gray-400" />
                    <h2 className="mt-4 text-[15px] font-semibold text-gray-950 dark:text-gray-100">
                        {zh ? '正在分析源码…' : 'Analyzing source code…'}
                    </h2>
                    <p className="mt-2 text-[13px] leading-5 text-gray-500">
                        {zh
                            ? '解析实体与调用关系，构建语义图谱。完成后即可生成 Profile 与浏览代码。'
                            : 'Parsing entities and call relations into the semantic graph. Profile and code browsing unlock when done.'}
                    </p>
                </div>
            </div>
        )
    }

    return (
        <div className="flex flex-1 items-center justify-center px-6 py-16">
            <div className="w-full max-w-md">
                <div
                    data-testid="source-upload-card"
                    onDragOver={(event) => {
                        event.preventDefault()
                        setDragOver(true)
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={onDrop}
                    className={cn(
                        'rounded-2xl border-2 border-dashed p-8 text-center transition-colors',
                        dragOver
                            ? 'border-gray-950 bg-gray-50 dark:border-gray-100 dark:bg-gray-900'
                            : 'border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950',
                    )}
                >
                    <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-gray-100 bg-gray-50 text-gray-500 dark:border-gray-800 dark:bg-gray-900">
                        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <UploadCloud className="h-5 w-5" />}
                    </span>
                    <h2 className="mt-4 text-[15px] font-semibold text-gray-950 dark:text-gray-100">
                        {analysisFailed
                            ? zh ? '分析失败，重新上传源码包' : 'Analysis failed — upload a new archive'
                            : zh ? '上传源码压缩包开始分析' : 'Upload a source archive to start analysis'}
                    </h2>
                    <p className="mt-2 text-[13px] leading-5 text-gray-500">
                        {zh
                            ? '拖拽 .zip 到这里，或点击选择文件（≤100MB）。上传完成后自动开始语义分析。'
                            : 'Drop a .zip here or choose a file (≤100MB). Semantic analysis starts automatically after upload.'}
                    </p>
                    {error && (
                        <p className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-[12px] font-medium text-destructive">
                            {error}
                        </p>
                    )}
                    <Button
                        size="sm"
                        className="mt-5 gap-1.5 rounded-full px-4"
                        disabled={busy}
                        onClick={() => inputRef.current?.click()}
                    >
                        <FileArchive className="h-3.5 w-3.5" />
                        {busy ? (zh ? '上传中…' : 'Uploading…') : zh ? '选择 ZIP 文件' : 'Choose ZIP file'}
                    </Button>
                    <input
                        ref={inputRef}
                        type="file"
                        accept=".zip,application/zip"
                        className="hidden"
                        onChange={(event) => {
                            pickFile(event.target.files?.[0])
                            event.target.value = ''
                        }}
                    />
                </div>
            </div>
        </div>
    )
}
