'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileArchive, FolderGit2, Globe, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select } from '@/components/ui/select'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { AnimatedSegmentedSwitch } from '@/components/codeset-workspace/AnimatedSegmentedSwitch'
import { useI18n } from '@/lib/i18n'

type SourceType = 'zip_upload' | 'git_url'
type Visibility = 'private' | 'public'

// 客户端名称长度上限，与 openapi 中同类 name 字段（maxLength 255）对齐；超长在前端拦截，不发请求。
const NAME_MAX_LENGTH = 255

interface NewCodesetDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
}

export function NewCodesetDialog({ open, onOpenChange }: NewCodesetDialogProps) {
    const { t } = useI18n()
    const router = useRouter()
    const queryClient = useQueryClient()
    const [name, setName] = useState('')
    const [description, setDescription] = useState('')
    const [visibility, setVisibility] = useState<Visibility>('private')
    const [sourceType, setSourceType] = useState<SourceType>('zip_upload')
    const [sourceUrl, setSourceUrl] = useState('')
    const [language, setLanguage] = useState('go')
    const [error, setError] = useState('')
    const sourceUrlInputRef = useRef<HTMLInputElement>(null)

    // 切换到 Git 导入时把焦点移到条件渲染的 URL 字段（字段此时才挂载，autoFocus 不可靠）。
    useEffect(() => {
        if (sourceType === 'git_url') {
            sourceUrlInputRef.current?.focus()
        }
    }, [sourceType])

    const resetForm = () => {
        setName('')
        setDescription('')
        setVisibility('private')
        setSourceType('zip_upload')
        setSourceUrl('')
        setLanguage('go')
        setError('')
    }

    const createMutation = useMutation({
        mutationFn: (trimmedName: string) =>
            api.projects.create({
                name: trimmedName,
                description,
                visibility,
                source_type: sourceType,
                source_url: sourceType === 'git_url' ? sourceUrl.trim() : undefined,
                language,
            }),
        onSuccess: (project) => {
            queryClient.invalidateQueries({ queryKey: ['projects'] })
            toast.success(t('newProject.createSuccess'))
            onOpenChange(false)
            resetForm()
            router.push(`/codesets/${project.id}`)
        },
        onError: (err) => {
            setError(err instanceof ApiError ? err.message : t('newProject.errorFallback'))
        },
    })

    const handleOpenChange = (next: boolean) => {
        // 提交进行中不允许关闭，避免创建结果与 UI 状态脱节。
        if (!next && createMutation.isPending) return
        onOpenChange(next)
    }

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        setError('')
        const trimmedName = name.trim()
        if (!trimmedName) {
            setError(t('newProject.nameRequired'))
            return
        }
        if (trimmedName.length > NAME_MAX_LENGTH) {
            setError(t('newProject.nameTooLong', { max: NAME_MAX_LENGTH }))
            return
        }
        createMutation.mutate(trimmedName)
    }

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent
                className="sm:max-w-[520px]"
                data-testid="new-codeset-dialog"
                showCloseButton={!createMutation.isPending}
            >
                <DialogHeader>
                    <DialogTitle>{t('newProject.title')}</DialogTitle>
                    <DialogDescription>{t('newProject.description')}</DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-5">
                    {error && (
                        <div role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2.5 text-sm font-medium text-destructive">
                            {error}
                        </div>
                    )}

                    <Input
                        label={t('newProject.name')}
                        placeholder={t('newProject.namePlaceholder')}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        autoFocus
                    />

                    <Textarea
                        label={t('newProject.descLabel')}
                        placeholder={t('newProject.descPlaceholder')}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className="min-h-[72px] resize-none"
                    />

                    <div className="space-y-2">
                        <p className="text-sm font-medium text-foreground">{t('newProject.sourceType')}</p>
                        <AnimatedSegmentedSwitch
                            ariaLabel={t('newProject.sourceType')}
                            className="grid w-full"
                            activeKey={sourceType}
                            onChange={(key) => setSourceType(key as SourceType)}
                            items={[
                                { key: 'zip_upload', label: t('newProject.zipUpload'), icon: FileArchive },
                                { key: 'git_url', label: t('newProject.gitImport'), icon: FolderGit2 },
                            ]}
                        />
                        {sourceType === 'git_url' && (
                            <>
                                <Input
                                    ref={sourceUrlInputRef}
                                    type="url"
                                    label={t('newProject.sourceUrl')}
                                    placeholder={t('newProject.sourceUrlPlaceholder')}
                                    value={sourceUrl}
                                    onChange={(e) => setSourceUrl(e.target.value)}
                                    required
                                />
                                <p className="text-xs leading-relaxed text-muted-foreground">
                                    {t('newProject.gitUrlProtocolHint')}
                                </p>
                            </>
                        )}
                        <p className="text-xs leading-relaxed text-muted-foreground">
                            {sourceType === 'zip_upload' ? t('newProject.zipHint') : t('newProject.gitHint')}
                        </p>
                    </div>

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

                    <div className="space-y-2">
                        <p className="text-sm font-medium text-foreground">{t('newProject.visibility')}</p>
                        <AnimatedSegmentedSwitch
                            ariaLabel={t('newProject.visibility')}
                            className="grid w-full"
                            activeKey={visibility}
                            onChange={(key) => setVisibility(key as Visibility)}
                            items={[
                                { key: 'private', label: t('newProject.private'), icon: Lock },
                                { key: 'public', label: t('newProject.public'), icon: Globe },
                            ]}
                        />
                        <p className="text-xs leading-relaxed text-muted-foreground">
                            {visibility === 'private' ? t('newProject.privateHint') : t('newProject.publicHint')}
                        </p>
                    </div>

                    <DialogFooter className="border-t pt-4">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleOpenChange(false)}
                            disabled={createMutation.isPending}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button type="submit" isLoading={createMutation.isPending}>
                            {t('newProject.create')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
