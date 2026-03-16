'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { CFGData } from '@/lib/api'

type CFGModalProps = {
    cfgData: CFGData
    onClose: () => void
    locale: string
}

export function CFGModal({ cfgData, onClose, locale }: CFGModalProps) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <div className="relative flex max-h-[90vh] w-[90vw] max-w-[1100px] flex-col rounded-xl border bg-card shadow-2xl">
                <div className="flex items-center justify-between border-b px-5 py-3">
                    <div className="flex items-center gap-3">
                        <h3 className="text-sm font-semibold text-foreground">
                            {locale === 'zh' ? '控制流图' : 'Control Flow Graph'}
                        </h3>
                        <Badge variant="secondary" className="text-xs">{cfgData.function_name}</Badge>
                        <Badge variant="outline" className="text-[10px]">
                            {locale === 'zh' ? `圈复杂度: ${cfgData.complexity}` : `Complexity: ${cfgData.complexity}`}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                            {cfgData.blocks.length} {locale === 'zh' ? '基本块' : 'blocks'}
                        </Badge>
                    </div>
                    <button
                        type="button"
                        className="flex h-7 w-7 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground"
                        onClick={onClose}
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <div className="flex-1 overflow-auto p-4">
                    <CFGCanvas data={cfgData} locale={locale} />
                </div>
                <div className="flex items-center gap-4 border-t px-5 py-2 text-[10px] text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                        <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: '#64748b' }} />
                        Next
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: '#16a34a' }} />
                        True
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: '#dc2626' }} />
                        False
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="inline-block h-2.5 w-2.5 rounded-sm border-2 border-emerald-500 bg-emerald-500/20" />
                        Entry
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="inline-block h-2.5 w-2.5 rounded-sm border-2 border-rose-500 bg-rose-500/20" />
                        Exit
                    </span>
                </div>
            </div>
        </div>
    )
}

function CFGCanvas({ data, locale }: { data: CFGData; locale: string }) {
    const canvasRef = useRef<HTMLCanvasElement>(null)

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas || !data.blocks.length) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        const BLOCK_W = 220
        const BLOCK_H = 56
        const H_GAP = 40
        const V_GAP = 70
        const PADDING = 40

        const blockMap = new Map(data.blocks.map(b => [b.id, b]))
        const children = new Map<string, { id: string; type: string }[]>()
        for (const e of data.edges) {
            const list = children.get(e.source) || []
            list.push({ id: e.target, type: e.branch_type })
            children.set(e.source, list)
        }

        const entryBlocks = data.blocks.filter(b => b.is_entry)
        if (entryBlocks.length === 0 && data.blocks.length > 0) {
            entryBlocks.push(data.blocks[0])
        }

        const layers: string[][] = []
        const layerOf = new Map<string, number>()
        const visited = new Set<string>()
        let queue = entryBlocks.map(b => b.id)
        for (const id of queue) {
            layerOf.set(id, 0)
            visited.add(id)
        }

        while (queue.length > 0) {
            const nextQueue: string[] = []
            for (const id of queue) {
                const layer = layerOf.get(id)!
                while (layers.length <= layer) layers.push([])
                layers[layer].push(id)
                for (const child of (children.get(id) || [])) {
                    if (!visited.has(child.id)) {
                        visited.add(child.id)
                        layerOf.set(child.id, layer + 1)
                        nextQueue.push(child.id)
                    }
                }
            }
            queue = nextQueue
        }

        for (const b of data.blocks) {
            if (!visited.has(b.id)) {
                visited.add(b.id)
                const layer = layers.length
                layerOf.set(b.id, layer)
                if (!layers[layer]) layers.push([])
                layers[layer].push(b.id)
            }
        }

        const maxPerLayer = Math.max(...layers.map(l => l.length), 1)
        const totalW = maxPerLayer * (BLOCK_W + H_GAP) - H_GAP + PADDING * 2
        const totalH = layers.length * (BLOCK_H + V_GAP) - V_GAP + PADDING * 2

        const dpr = window.devicePixelRatio || 1
        canvas.width = totalW * dpr
        canvas.height = totalH * dpr
        canvas.style.width = `${totalW}px`
        canvas.style.height = `${totalH}px`
        ctx.scale(dpr, dpr)

        const pos = new Map<string, { x: number; y: number }>()
        for (let li = 0; li < layers.length; li++) {
            const layer = layers[li]
            const layerW = layer.length * (BLOCK_W + H_GAP) - H_GAP
            const offsetX = (totalW - layerW) / 2
            for (let ni = 0; ni < layer.length; ni++) {
                pos.set(layer[ni], {
                    x: offsetX + ni * (BLOCK_W + H_GAP),
                    y: PADDING + li * (BLOCK_H + V_GAP),
                })
            }
        }

        ctx.clearRect(0, 0, totalW, totalH)

        for (const edge of data.edges) {
            const from = pos.get(edge.source)
            const to = pos.get(edge.target)
            if (!from || !to) continue

            const fromCx = from.x + BLOCK_W / 2
            const fromBy = from.y + BLOCK_H
            const toCx = to.x + BLOCK_W / 2
            const toTy = to.y

            let color = '#64748b'
            if (edge.branch_type === 'true') color = '#16a34a'
            else if (edge.branch_type === 'false') color = '#dc2626'

            ctx.strokeStyle = color
            ctx.lineWidth = 2
            ctx.beginPath()

            const isBackEdge = (layerOf.get(edge.target) ?? 0) <= (layerOf.get(edge.source) ?? 0)

            if (isBackEdge) {
                const side = fromCx <= totalW / 2 ? -1 : 1
                const offsetAmt = 30
                ctx.moveTo(fromCx + side * (BLOCK_W / 2), from.y + BLOCK_H / 2)
                ctx.bezierCurveTo(
                    fromCx + side * (BLOCK_W / 2 + offsetAmt), from.y + BLOCK_H / 2,
                    toCx + side * (BLOCK_W / 2 + offsetAmt), to.y + BLOCK_H / 2,
                    toCx + side * (BLOCK_W / 2), to.y + BLOCK_H / 2,
                )
            } else {
                ctx.moveTo(fromCx, fromBy)
                ctx.bezierCurveTo(fromCx, fromBy + V_GAP * 0.4, toCx, toTy - V_GAP * 0.4, toCx, toTy)
            }
            ctx.stroke()

            const arrowSize = 6
            if (isBackEdge) {
                const side = fromCx <= totalW / 2 ? -1 : 1
                const ax = toCx + side * (BLOCK_W / 2)
                const ay = to.y + BLOCK_H / 2
                ctx.fillStyle = color
                ctx.beginPath()
                ctx.moveTo(ax - side * arrowSize, ay - arrowSize)
                ctx.lineTo(ax, ay)
                ctx.lineTo(ax - side * arrowSize, ay + arrowSize)
                ctx.fill()
            } else {
                ctx.fillStyle = color
                ctx.beginPath()
                ctx.moveTo(toCx - arrowSize, toTy - arrowSize)
                ctx.lineTo(toCx, toTy)
                ctx.lineTo(toCx + arrowSize, toTy - arrowSize)
                ctx.fill()
            }

            if (edge.branch_type && edge.branch_type !== 'next') {
                const midX = (fromCx + toCx) / 2
                const midY = (fromBy + toTy) / 2
                ctx.font = '10px sans-serif'
                ctx.fillStyle = color
                ctx.textAlign = 'center'
                ctx.fillText(edge.branch_type, midX + 12, midY)
            }
        }

        for (const block of data.blocks) {
            const p = pos.get(block.id)
            if (!p) continue

            let borderColor = '#334155'
            let bgColor = '#f8fafc'
            if (block.is_entry) { borderColor = '#059669'; bgColor = '#ecfdf5' }
            if (block.is_exit) { borderColor = '#e11d48'; bgColor = '#fff1f2' }

            ctx.fillStyle = 'rgba(0,0,0,0.06)'
            ctx.beginPath()
            ctx.roundRect(p.x + 2, p.y + 2, BLOCK_W, BLOCK_H, 6)
            ctx.fill()

            ctx.fillStyle = bgColor
            ctx.beginPath()
            ctx.roundRect(p.x, p.y, BLOCK_W, BLOCK_H, 6)
            ctx.fill()
            ctx.strokeStyle = borderColor
            ctx.lineWidth = 1.5
            ctx.stroke()

            const indexLabel = `B${block.index}`
            ctx.font = 'bold 10px sans-serif'
            ctx.fillStyle = '#ffffff'
            const badgeW = ctx.measureText(indexLabel).width + 10
            ctx.beginPath()
            ctx.roundRect(p.x + 6, p.y + 5, badgeW, 16, 3)
            ctx.fillStyle = borderColor
            ctx.fill()
            ctx.fillStyle = '#ffffff'
            ctx.textAlign = 'left'
            ctx.textBaseline = 'middle'
            ctx.fillText(indexLabel, p.x + 11, p.y + 13)

            if (block.is_entry || block.is_exit) {
                const tag = block.is_entry ? 'ENTRY' : 'EXIT'
                ctx.font = 'bold 9px sans-serif'
                const tagW = ctx.measureText(tag).width + 8
                ctx.beginPath()
                ctx.roundRect(p.x + BLOCK_W - tagW - 6, p.y + 5, tagW, 14, 3)
                ctx.fillStyle = borderColor
                ctx.fill()
                ctx.fillStyle = '#ffffff'
                ctx.textAlign = 'center'
                ctx.fillText(tag, p.x + BLOCK_W - tagW / 2 - 6, p.y + 12)
            }

            if (block.comment) {
                ctx.font = '11px monospace'
                ctx.fillStyle = '#475569'
                ctx.textAlign = 'left'
                ctx.textBaseline = 'middle'
                const maxTextW = BLOCK_W - 16
                let text = block.comment
                while (ctx.measureText(text).width > maxTextW && text.length > 1) {
                    text = text.slice(0, -1)
                }
                if (text !== block.comment) text += '\u2026'
                ctx.fillText(text, p.x + 8, p.y + BLOCK_H / 2 + 10)
            }
        }
    }, [data])

    if (!data.blocks.length) {
        return (
            <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
                {locale === 'zh' ? '该函数没有控制流图数据' : 'No CFG data available for this function'}
            </div>
        )
    }

    return <canvas ref={canvasRef} className="mx-auto block" />
}
