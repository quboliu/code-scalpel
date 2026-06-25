'use client'

import { Download, FileImage, FileText, Save } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { EngineAdapter } from '../lib/engines/types'
import { downloadBlob, exportDiagram, type ExportFormat } from '../lib/export'
import { SaveAsDialog } from './SaveAsDialog'

interface Props {
    adapter: EngineAdapter
    source: string
    triggerLabel?: string
    buttonClassName?: string
}

const FORMATS: { fmt: ExportFormat; label: string; icon: typeof FileImage }[] = [
    { fmt: 'svg', label: 'SVG', icon: FileImage },
    { fmt: 'png', label: 'PNG', icon: FileImage },
    { fmt: 'pdf', label: 'PDF', icon: FileText },
]

export function ExportMenu({ adapter, source, triggerLabel = '导出', buttonClassName }: Props) {
    const [open, setOpen] = useState(false)
    const [busy, setBusy] = useState<ExportFormat | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [saveAsOpen, setSaveAsOpen] = useState(false)

    async function go(fmt: ExportFormat) {
        setBusy(fmt)
        setError(null)
        try {
            const { blob, filename } = await exportDiagram(adapter, source, fmt)
            downloadBlob(blob, filename)
            setOpen(false)
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : String(err))
        } finally {
            setBusy(null)
        }
    }

    return (
        <div className="relative">
            <Button
                size="sm"
                variant="outline"
                className={cn('h-8 gap-1.5 rounded-full border-black/[0.08] bg-white text-xs hover:bg-neutral-50', buttonClassName)}
                onClick={() => setOpen((v) => !v)}
            >
                <Download className="h-3.5 w-3.5" />
                {triggerLabel}
            </Button>

            {open && (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
                    <div className="absolute right-0 top-full z-50 mt-1 w-44 rounded-xl border border-black/[0.08] bg-white shadow-md">
                        <div className="p-1">
                            {FORMATS.map(({ fmt, label, icon: Icon }) => (
                                <button
                                    key={fmt}
                                    onClick={() => go(fmt)}
                                    disabled={!!busy}
                                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-neutral-50 disabled:opacity-50"
                                >
                                    <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                                    <span>{label}</span>
                                    {busy === fmt && (
                                        <span className="ml-auto text-[10px] text-muted-foreground">…</span>
                                    )}
                                </button>
                            ))}
                            <div className="my-1 h-px bg-black/[0.06]" />
                            <button
                                onClick={() => {
                                    setOpen(false)
                                    setSaveAsOpen(true)
                                }}
                                disabled={!!busy}
                                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-neutral-50 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5 text-muted-foreground" />
                                <span>另存为图集…</span>
                            </button>
                        </div>
                        {error && (
                            <div className="border-t border-black/[0.06] p-2">
                                <pre className="whitespace-pre-wrap text-[10px] text-destructive">{error}</pre>
                            </div>
                        )}
                    </div>
                </>
            )}

            <SaveAsDialog
                open={saveAsOpen}
                onOpenChange={setSaveAsOpen}
                engineId={adapter.id}
                source={source}
            />
        </div>
    )
}
