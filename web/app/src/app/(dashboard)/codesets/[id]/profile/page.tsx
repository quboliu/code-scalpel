'use client'

import { useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronRight, Flame, Upload, X } from 'lucide-react'
import { toast } from 'sonner'
import { api, type ProfileHotspotEntry } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export default function ProfilePage() {
    const { locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null)

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const { data: profileList } = useQuery({
        queryKey: ['profiles', projectId],
        queryFn: () => api.profile.list(projectId),
    })

    const { data: hotspotsData } = useQuery({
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
            toast.error(err instanceof Error ? err.message : 'Upload failed')
        },
    })

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) {
            uploadMutation.mutate(file)
        }
        e.target.value = ''
    }

    const profiles = profileList?.profiles || []

    // Auto-select first profile if none selected
    if (!selectedProfileId && profiles.length > 0) {
        setSelectedProfileId(profiles[0].id)
    }

    const hotspots = hotspotsData?.hotspots || []
    const maxCum = hotspots.length > 0 ? hotspots[0].cum_samples : 1

    return (
        <div className="space-y-6">
            <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Link href="/codesets" className="hover:text-foreground transition-colors">
                    {locale === 'zh' ? '代码集' : 'Codesets'}
                </Link>
                <ChevronRight className="h-3.5 w-3.5" />
                <Link href={`/codesets/${projectId}`} className="hover:text-foreground transition-colors">
                    {project?.name || projectId}
                </Link>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="text-foreground font-medium">{locale === 'zh' ? '性能分析' : 'Profile'}</span>
            </nav>

            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        <Flame className="inline h-6 w-6 mr-2 text-orange-500" />
                        {locale === 'zh' ? '性能热点分析' : 'Performance Profiling'}
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {locale === 'zh' ? '上传 pprof 文件，查看 CPU/内存热点函数' : 'Upload pprof files to view CPU/memory hotspot functions'}
                    </p>
                </div>
                <div>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".prof,.pb.gz,.pprof"
                        className="hidden"
                        onChange={handleFileSelect}
                    />
                    <Button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadMutation.isPending}
                    >
                        <Upload className="h-4 w-4 mr-2" />
                        {uploadMutation.isPending
                            ? (locale === 'zh' ? '上传中...' : 'Uploading...')
                            : (locale === 'zh' ? '上传 Profile' : 'Upload Profile')}
                    </Button>
                </div>
            </div>

            {/* Profile list */}
            {profiles.length > 0 && (
                <div className="flex flex-wrap gap-2">
                    {profiles.map((p) => (
                        <button
                            key={p.id}
                            type="button"
                            onClick={() => setSelectedProfileId(p.id)}
                            className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                                selectedProfileId === p.id
                                    ? 'border-primary bg-primary/5 text-foreground'
                                    : 'border-border bg-card text-muted-foreground hover:bg-muted'
                            }`}
                        >
                            <span className="block font-medium">{p.name}</span>
                            <span className="block mt-0.5">
                                <Badge variant="secondary" className="text-[10px] mr-1">{p.type}</Badge>
                                {p.samples.toLocaleString()} {locale === 'zh' ? '采样' : 'samples'}
                            </span>
                        </button>
                    ))}
                </div>
            )}

            {/* Hotspots table */}
            {selectedProfileId && hotspots.length > 0 && (
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Flame className="h-4 w-4 text-orange-500" />
                            {locale === 'zh' ? '热点函数排行' : 'Function Hotspots'}
                            <Badge variant="outline" className="text-[10px] ml-2">
                                {hotspotsData?.profile_type} — {hotspotsData?.total_samples?.toLocaleString()} {locale === 'zh' ? '总采样' : 'total samples'}
                            </Badge>
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                                <thead>
                                    <tr className="border-b text-muted-foreground">
                                        <th className="py-2 pr-3 text-left font-semibold w-8">#</th>
                                        <th className="py-2 pr-3 text-left font-semibold">{locale === 'zh' ? '函数' : 'Function'}</th>
                                        <th className="py-2 px-3 text-right font-semibold whitespace-nowrap">Flat</th>
                                        <th className="py-2 px-3 text-right font-semibold whitespace-nowrap">Flat %</th>
                                        <th className="py-2 px-3 text-right font-semibold whitespace-nowrap">Cum</th>
                                        <th className="py-2 px-3 text-right font-semibold whitespace-nowrap">Cum %</th>
                                        <th className="py-2 pl-3 text-left font-semibold w-32">{locale === 'zh' ? '热度' : 'Heat'}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {hotspots.map((h: ProfileHotspotEntry, i: number) => {
                                        const heatPct = maxCum > 0 ? (h.cum_samples / maxCum) * 100 : 0
                                        return (
                                            <tr key={h.function} className="border-b border-border/50 hover:bg-muted/30">
                                                <td className="py-1.5 pr-3 text-muted-foreground">{i + 1}</td>
                                                <td className="py-1.5 pr-3 font-mono text-foreground break-all max-w-[400px]">{h.function}</td>
                                                <td className="py-1.5 px-3 text-right font-mono">{h.flat_samples.toLocaleString()}</td>
                                                <td className="py-1.5 px-3 text-right font-mono">{h.flat_percent.toFixed(1)}%</td>
                                                <td className="py-1.5 px-3 text-right font-mono font-medium">{h.cum_samples.toLocaleString()}</td>
                                                <td className="py-1.5 px-3 text-right font-mono font-medium">{h.cum_percent.toFixed(1)}%</td>
                                                <td className="py-1.5 pl-3">
                                                    <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                                                        <div
                                                            className="h-full rounded-full"
                                                            style={{
                                                                width: `${Math.max(heatPct, 2)}%`,
                                                                backgroundColor: heatPct > 50 ? '#ef4444' : heatPct > 20 ? '#f97316' : '#eab308',
                                                            }}
                                                        />
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Empty state */}
            {profiles.length === 0 && (
                <Card>
                    <CardContent className="flex flex-col items-center justify-center py-16 text-center">
                        <Flame className="h-12 w-12 text-muted-foreground/30 mb-4" />
                        <h3 className="text-lg font-semibold text-foreground">
                            {locale === 'zh' ? '暂无性能数据' : 'No Profile Data'}
                        </h3>
                        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                            {locale === 'zh'
                                ? '上传 Go pprof 文件（.prof / .pb.gz）查看 CPU、内存等性能热点。可使用 go test -cpuprofile=cpu.prof 生成。'
                                : 'Upload a Go pprof file (.prof / .pb.gz) to view CPU, memory and other performance hotspots. Generate with: go test -cpuprofile=cpu.prof'}
                        </p>
                        <Button
                            className="mt-4"
                            variant="outline"
                            onClick={() => fileInputRef.current?.click()}
                        >
                            <Upload className="h-4 w-4 mr-2" />
                            {locale === 'zh' ? '上传 Profile' : 'Upload Profile'}
                        </Button>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
