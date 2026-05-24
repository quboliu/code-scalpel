'use client'

import type { EngineAdapter } from './engines/types'

/**
 * 统一导出 —— SVG / PNG / PDF。
 *
 * 实现策略：
 * - SVG: 走 adapter.export(source, 'svg') —— 各 adapter 已实现
 * - PNG: 先拿 SVG → 渲染到 <canvas> → toBlob('image/png')
 * - PDF: PNG → jsPDF.addImage —— 单页 A4 居中适配
 *
 * 例外：
 * - Draw.io 没有 adapter-level export（需要 iframe postMessage action='export'），
 *   Phase 4 先抛错；Phase 5 用户文档里说明 "Draw.io 用内置导出"
 */

export type ExportFormat = 'svg' | 'png' | 'pdf'

export async function exportDiagram(
    adapter: EngineAdapter,
    source: string,
    format: ExportFormat,
): Promise<{ blob: Blob; filename: string }> {
    const filename = `${adapter.id}-${Date.now()}.${format}`

    if (adapter.id === 'drawio') {
        throw new Error('Draw.io 请使用画布内置的 File → Export 菜单导出')
    }

    if (format === 'svg') {
        const blob = await adapter.export(source, 'svg')
        return { blob, filename }
    }

    // PNG / PDF 都基于 SVG
    const svgBlob = await adapter.export(source, 'svg')
    const svgText = await svgBlob.text()
    const pngBlob = await svgToPng(svgText, 2) // 2x DPR

    if (format === 'png') {
        return { blob: pngBlob, filename }
    }

    // PDF：PNG → jsPDF
    const jsPDFModule = await import('jspdf')
    const JsPDF = jsPDFModule.jsPDF
    const dataUrl = await blobToDataUrl(pngBlob)
    const img = await loadImage(dataUrl)
    const a4w = 595
    const a4h = 842
    const pad = 40
    const maxW = a4w - 2 * pad
    const maxH = a4h - 2 * pad
    let w = img.width
    let h = img.height
    const ratio = Math.min(maxW / w, maxH / h, 1)
    w *= ratio
    h *= ratio
    const pdf = new JsPDF({ unit: 'pt', format: 'a4' })
    pdf.addImage(dataUrl, 'PNG', (a4w - w) / 2, (a4h - h) / 2, w, h)
    const arr = pdf.output('arraybuffer') as ArrayBuffer
    return { blob: new Blob([arr], { type: 'application/pdf' }), filename }
}

/** SVG 文本 → PNG Blob（通过 Image + Canvas） */
async function svgToPng(svgText: string, scale = 2): Promise<Blob> {
    // 取 SVG 自带的 width/height，没有就用 viewBox 推断
    const { width, height } = inferSvgSize(svgText)

    const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)
    try {
        const img = await loadImage(url)
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(width * scale)
        canvas.height = Math.round(height * scale)
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas 2D context unavailable')
        ctx.fillStyle = 'white'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        return await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
                (b) => (b ? resolve(b) : reject(new Error('canvas.toBlob returned null'))),
                'image/png',
            )
        })
    } finally {
        URL.revokeObjectURL(url)
    }
}

function inferSvgSize(svgText: string): { width: number; height: number } {
    const wMatch = svgText.match(/<svg[^>]*\swidth="(\d+(?:\.\d+)?)(?:px)?"/i)
    const hMatch = svgText.match(/<svg[^>]*\sheight="(\d+(?:\.\d+)?)(?:px)?"/i)
    if (wMatch && hMatch) {
        return { width: Number(wMatch[1]), height: Number(hMatch[1]) }
    }
    const vbMatch = svgText.match(/viewBox="([^"]+)"/i)
    if (vbMatch) {
        const parts = vbMatch[1].split(/\s+/).map(Number)
        if (parts.length === 4) return { width: parts[2], height: parts[3] }
    }
    return { width: 1200, height: 800 }
}

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error(`failed to load image: ${src.slice(0, 80)}`))
        img.src = src
    })
}

function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const r = new FileReader()
        r.onload = () => resolve(r.result as string)
        r.onerror = () => reject(new Error('FileReader error'))
        r.readAsDataURL(blob)
    })
}

export function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}
