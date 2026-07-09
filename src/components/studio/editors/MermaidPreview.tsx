'use client'

import { useEffect, useState } from 'react'
import { renderMermaidSafely } from '@/lib/mermaid/safe-render'
import { sanitizeSvg } from '@/lib/studio/sanitizeSvg'

/* Client-side Mermaid render for the DSL family's 预览 mode. mermaid@11 is bundled, so
   no server round-trip. Dynamically imported (it touches document) and re-initialised
   per render to follow the host light/dark theme. Debounced so typing stays smooth. */

let seq = 0

export default function MermaidPreview({ source }: { source: string }) {
  const [svg, setSvg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    let alive = true
    const id = `studio-mmd-${++seq}`
    const timer = setTimeout(async () => {
      try {
        const mermaid = (await import('mermaid')).default
        const dark = document.documentElement.classList.contains('dark')
        mermaid.initialize({
          startOnLoad: false,
          theme: dark ? 'dark' : 'default',
          securityLevel: 'strict',
          fontFamily: 'inherit',
        })
        const svg = await renderMermaidSafely(mermaid, id, source.trim() || 'graph TD\n  empty[ ]')
        if (alive) {
          setSvg(sanitizeSvg(svg))
          setErr('')
        }
      } catch (e) {
        document.getElementById(id)?.remove()
        document.getElementById(`d${id}`)?.remove()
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
        Mermaid parse error: {err}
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
