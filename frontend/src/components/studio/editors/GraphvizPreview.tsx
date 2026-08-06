'use client'

import { useEffect, useState } from 'react'
import { sanitizeSvg } from '@/lib/studio/sanitizeSvg'

/* Client-side Graphviz render for the DSL family's 预览 mode, via the bundled
   @viz-js/viz (WASM) — no server round-trip. Dynamically imported, debounced. */

export default function GraphvizPreview({ source }: { source: string }) {
  const [svg, setSvg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    let alive = true
    const timer = setTimeout(async () => {
      try {
        const { instance } = await import('@viz-js/viz')
        const viz = await instance()
        const out = viz.renderString(source.trim() || 'digraph { empty }', { format: 'svg' })
        if (alive) {
          setSvg(sanitizeSvg(out))
          setErr('')
        }
      } catch (e) {
        if (alive) setErr(e instanceof Error ? e.message : String(e))
      }
    }, 250)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [source])

  if (err) {
    return (
      <div className="mx-auto max-w-[760px] whitespace-pre-wrap px-8 py-10 font-mono text-[12px] text-rose-500">
        Graphviz parse error: {err}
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
