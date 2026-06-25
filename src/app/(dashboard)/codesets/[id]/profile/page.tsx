'use client'

import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { Flame, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { api, type ProfileHotspotEntry } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { cn } from '@/lib/utils'

export default function ProfilePage() {
    const { locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null)
    const zh = locale === 'zh'

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const { data: profileList, isLoading: profilesLoading } = useQuery({
        queryKey: ['profiles', projectId],
        queryFn: () => api.profile.list(projectId),
    })

    const { data: hotspotsData, isLoading: hotspotsLoading } = useQuery({
        queryKey: ['profile-hotspots', projectId, selectedProfileId],
        queryFn: () => api.profile.hotspots(projectId, selectedProfileId!),
        enabled: !!selectedProfileId,
    })

    const uploadMutation = useMutation({
        mutationFn: (file: File) => api.profile.upload(projectId, file),
        onSuccess: (data) => {
            toast.success(locale === 'zh' ? `已上传 ${data.name}` : `Uploaded ${data.name}`)
            queryClient.invalidateQueries({ queryKey: ['profiles', projectId] })
            setSelectedProfileId(data.id)
        },
        onError: (err) => {
            toast.error(err instanceof Error ? err.message : (locale === 'zh' ? '上传失败' : 'Upload failed'))
        },
    })

    const profiles = profileList?.profiles || []

    useEffect(() => {
        if (!selectedProfileId && profiles.length > 0) {
            setSelectedProfileId(profiles[0].id)
        }
    }, [profiles, selectedProfileId])

    const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) {
            uploadMutation.mutate(file)
        }
        e.target.value = ''
    }

    const hotspots = hotspotsData?.hotspots || []
    const maxCum = hotspots.length > 0 ? hotspots[0].cum_samples : 1

    const uploadButton = (
        <>
            <input
                ref={fileInputRef}
                type="file"
                accept=".prof,.pb.gz,.pprof"
                className="hidden"
                onChange={handleFileSelect}
            />
            <Button
                size="sm"
                className="gap-1.5 rounded-full px-3.5"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadMutation.isPending}
            >
                <Upload className="h-4 w-4" />
                {uploadMutation.isPending
                    ? (zh ? '上传中...' : 'Uploading...')
                    : (zh ? '上传 Profile' : 'Upload Profile')}
            </Button>
        </>
    )

    return (
        <div className="space-y-5">
            <PageHeader
                title={zh ? '性能热点分析' : 'Performance Profiling'}
                count={project?.name || projectId.slice(0, 12)}
                description={zh ? '上传 pprof 文件，查看 CPU、内存等性能热点函数。' : 'Upload pprof files to view CPU, memory, and other hotspot functions.'}
                action={uploadButton}
            />

            {profilesLoading ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <CardSkeleton key={i} className="h-24" />
                    ))}
                </div>
            ) : profiles.length > 0 ? (
                <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-semibold text-neutral-950">{zh ? 'Profile 文件' : 'Profile files'}</h2>
                        <Tag label={zh ? `${profiles.length} 个文件` : `${profiles.length} files`} variant="neutral" />
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {profiles.map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => setSelectedProfileId(p.id)}
                                className={cn(
                                    'min-w-[180px] rounded-xl border px-3 py-2 text-left text-xs transition-colors',
                                    selectedProfileId === p.id
                                        ? 'border-black bg-black text-white shadow-sm'
                                        : 'border-black/[0.08] bg-white text-neutral-500 hover:border-black/15 hover:bg-neutral-50 hover:text-neutral-950'
                                )}
                            >
                                <span className="block truncate text-sm font-semibold">{p.name}</span>
                                <span className="mt-1 flex items-center gap-1.5">
                                    <span className={cn(
                                        'inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-medium',
                                        selectedProfileId === p.id
                                            ? 'border-white/20 bg-white/10 text-white'
                                            : 'border-black/[0.06] bg-neutral-50 text-neutral-600'
                                    )}>
                                        {p.type}
                                    </span>
                                    <span className="tabular-nums">
                                        {p.samples.toLocaleString()} {zh ? '采样' : 'samples'}
                                    </span>
                                </span>
                            </button>
                        ))}
                    </div>
                </section>
            ) : null}

            {selectedProfileId && (hotspotsLoading || hotspots.length > 0) && (
                <Card className="border-black/[0.07] bg-white shadow-sm">
                    <CardHeader className="p-4 pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <CardTitle className="flex items-center gap-2 text-base text-neutral-950">
                                <Flame className="h-4 w-4 text-rose-500" />
                                {zh ? '热点函数排行' : 'Function Hotspots'}
                            </CardTitle>
                            {hotspotsData ? (
                                <div className="flex flex-wrap gap-1.5">
                                    <Tag label={hotspotsData.profile_type || (zh ? '未知类型' : 'Unknown type')} variant="neutral" />
                                    <Tag
                                        label={`${hotspotsData.total_samples?.toLocaleString()} ${zh ? '总采样' : 'total samples'}`}
                                        variant="neutral"
                                    />
                                </div>
                            ) : null}
                        </div>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                        {hotspotsLoading ? (
                            <div className="space-y-2">
                                {Array.from({ length: 8 }).map((_, i) => (
                                    <div key={i} className="h-8 animate-pulse rounded-md bg-neutral-100" />
                                ))}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[860px] text-xs">
                                    <thead className="bg-neutral-50 text-neutral-500">
                                        <tr className="border-b border-black/[0.06]">
                                            <th className="w-8 px-3 py-2 text-left font-medium">#</th>
                                            <th className="px-3 py-2 text-left font-medium">{zh ? '函数' : 'Function'}</th>
                                            <th className="px-3 py-2 text-right font-medium whitespace-nowrap">Flat</th>
                                            <th className="px-3 py-2 text-right font-medium whitespace-nowrap">Flat %</th>
                                            <th className="px-3 py-2 text-right font-medium whitespace-nowrap">Cum</th>
                                            <th className="px-3 py-2 text-right font-medium whitespace-nowrap">Cum %</th>
                                            <th className="w-32 px-3 py-2 text-left font-medium">{zh ? '热度' : 'Heat'}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-black/[0.06]">
                                        {hotspots.map((h: ProfileHotspotEntry, i: number) => {
                                            const heatPct = maxCum > 0 ? (h.cum_samples / maxCum) * 100 : 0
                                            return (
                                                <tr key={h.function} className="hover:bg-neutral-50/70">
                                                    <td className="px-3 py-2 text-neutral-400">{i + 1}</td>
                                                    <td className="max-w-[420px] break-all px-3 py-2 font-mono text-neutral-950">{h.function}</td>
                                                    <td className="px-3 py-2 text-right font-mono tabular-nums text-neutral-600">{h.flat_samples.toLocaleString()}</td>
                                                    <td className="px-3 py-2 text-right font-mono tabular-nums text-neutral-600">{h.flat_percent.toFixed(1)}%</td>
                                                    <td className="px-3 py-2 text-right font-mono font-medium tabular-nums text-neutral-950">{h.cum_samples.toLocaleString()}</td>
                                                    <td className="px-3 py-2 text-right font-mono font-medium tabular-nums text-neutral-950">{h.cum_percent.toFixed(1)}%</td>
                                                    <td className="px-3 py-2">
                                                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-neutral-100">
                                                            <div
                                                                className={cn(
                                                                    'h-full rounded-full',
                                                                    heatPct > 50 ? 'bg-red-500' : heatPct > 20 ? 'bg-rose-400' : 'bg-neutral-400'
                                                                )}
                                                                style={{ width: `${Math.max(heatPct, 2)}%` }}
                                                            />
                                                        </div>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {!profilesLoading && profiles.length === 0 && (
                <EmptyState
                    icon={<Flame className="h-12 w-12" />}
                    title={zh ? '暂无性能数据' : 'No Profile Data'}
                    description={
                        zh
                            ? '上传 Go pprof 文件（.prof / .pb.gz）查看 CPU、内存等性能热点。可使用 go test -cpuprofile=cpu.prof 生成。'
                            : 'Upload a Go pprof file (.prof / .pb.gz) to view CPU, memory, and other hotspots. Generate with: go test -cpuprofile=cpu.prof'
                    }
                    action={
                        <Button
                            size="sm"
                            className="gap-1.5 rounded-full px-3.5"
                            onClick={() => fileInputRef.current?.click()}
                        >
                            <Upload className="h-4 w-4" />
                            {zh ? '上传 Profile' : 'Upload Profile'}
                        </Button>
                    }
                />
            )}
        </div>
    )
}
