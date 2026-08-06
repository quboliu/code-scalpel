'use client'

import { useEffect, useState } from 'react'
import { fetchCsResponse } from '@/lib/api'
import { sanitizeSvg } from '@/lib/studio/sanitizeSvg'

/* Server-rendered preview for engines the backend renders (d2, plantuml). POSTs the raw
   source to the existing /api/cs/render/{engine} proxy and injects the returned SVG.
   Degrades to a clear message when the renderer/sidecar isn't running. Debounced. */

export default function ServerRenderPreview({ engine, source }: { engine: 'd2' | 'plantuml'; source: string }) {
  const [svg, setSvg] = useState('')
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let alive = true
    // 空源码不发渲染请求：渲染器对空输入返回 500，新建文件立即预览会白吃一个
    // 502 报错（ST 用例 D-5）。空即空态，不打网络。
    if (!source.trim()) {
      setSvg('')
      setErr('')
      setLoading(false)
      return
    }
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetchCsResponse(`/api/cs/render/${engine}`, {
          method: 'POST',
          body: source,
          headers: { 'Content-Type': 'text/plain' },
          cache: 'no-store',
        })
        const text = await res.text()
        if (!res.ok) throw new Error(text.slice(0, 200) || `${res.status}`)
        if (alive) {
          setSvg(sanitizeSvg(text))
          setErr('')
        }
      } catch (e) {
        if (alive) setErr(e instanceof Error ? e.message : String(e))
      } finally {
        if (alive) setLoading(false)
      }
    }, 400)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [engine, source])

  if (err) {
    return (
      <div className="mx-auto max-w-[760px] whitespace-pre-wrap px-8 py-10 font-mono text-[12px] text-rose-500">
        {engine} render failed: {err}
        <div className="mt-1 text-gray-400">The backend render service must be online.</div>
      </div>
    )
  }
  if (loading && !svg) {
    return <div className="flex min-h-full items-center justify-center text-sm text-gray-400">Rendering...</div>
  }
  if (!svg && !source.trim()) {
    return (
      <div data-testid="render-preview-empty" className="flex min-h-full items-center justify-center text-sm text-gray-400">
        Empty diagram — write some {engine} source to preview.
      </div>
    )
  }
  return (
    <div
      className="flex min-h-full items-center justify-center p-8 [&_svg]:max-w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
