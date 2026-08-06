'use client'

import React, { useEffect, useRef } from 'react'
import type { CanvasComponentProps, CanvasImperativeApi } from '@/components/draw/engines/types'

const DRAWIO_ORIGIN = 'https://embed.diagrams.net'
const DRAWIO_URL = `${DRAWIO_ORIGIN}/?embed=1&proto=json&spin=1&ui=kennedy&libraries=0&saveAndExit=0&noSaveBtn=1`

/** 双向绑定的 Draw.io iframe 包装。
 *
 * - iframe 加载 embed.diagrams.net
 * - iframe 'init' → parent postMessage `{action:'load', xml, autosave:1}`
 * - iframe 'autosave' / 'save' → 调用 props.onChange({ xml })
 * - parent apiRef.current.updateFromSource(source) → postMessage `{action:'load', xml}` 推新 XML
 *
 * 防环路：lastAppliedSourceRef 记录"刚 load 过去的 xml"，autosave 回灌如果 xml 没变就跳过
 */
export function DrawIoCanvas({ initialData, onChange, apiRef }: CanvasComponentProps) {
    const iframeRef = useRef<HTMLIFrameElement | null>(null)
    const lastAppliedSourceRef = useRef<string>('')
    const onChangeRef = useRef(onChange)
    onChangeRef.current = onChange

    // 把 initial XML 用一个 ref 暂存——只在 iframe init 时 load 一次
    const initialXmlRef = useRef<string>(
        typeof initialData === 'string' ? initialData : ((initialData as { xml?: string })?.xml ?? ''),
    )

    useEffect(() => {
        function handleMessage(e: MessageEvent) {
            if (e.origin !== DRAWIO_ORIGIN) return
            if (typeof e.data !== 'string') return
            let msg: { event?: string; xml?: string }
            try {
                msg = JSON.parse(e.data)
            } catch {
                return
            }
            if (msg.event === 'init') {
                const xml = initialXmlRef.current
                lastAppliedSourceRef.current = xml
                iframeRef.current?.contentWindow?.postMessage(
                    JSON.stringify({ action: 'load', xml, autosave: 1 }),
                    DRAWIO_ORIGIN,
                )
                return
            }
            if ((msg.event === 'autosave' || msg.event === 'save') && typeof msg.xml === 'string') {
                if (msg.xml === lastAppliedSourceRef.current) return
                lastAppliedSourceRef.current = msg.xml
                onChangeRef.current({ xml: msg.xml })
            }
        }
        window.addEventListener('message', handleMessage)
        return () => window.removeEventListener('message', handleMessage)
    }, [])

    // imperative API：父层在 source 变化时通知画布 reload
    useEffect(() => {
        if (!apiRef) return
        const api: CanvasImperativeApi = {
            updateFromSource: (source: string) => {
                if (source === lastAppliedSourceRef.current) return
                lastAppliedSourceRef.current = source
                iframeRef.current?.contentWindow?.postMessage(
                    JSON.stringify({ action: 'load', xml: source, autosave: 1 }),
                    DRAWIO_ORIGIN,
                )
            },
        }
        apiRef.current = api
        return () => {
            apiRef.current = null
        }
    }, [apiRef])

    // 用 relative+absolute fill 把 iframe 从 flex 高度计算里拽出来；
    // 跟 ExcalidrawCanvas 同理，避免 h-full 在 flex 链路里坍缩到 0。
    return (
        <div className="relative h-full w-full">
            <iframe
                ref={iframeRef}
                src={DRAWIO_URL}
                title="Draw.io"
                className="absolute inset-0 h-full w-full border-0"
                allow="clipboard-read; clipboard-write"
            />
        </div>
    )
}
