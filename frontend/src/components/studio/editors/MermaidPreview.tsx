'use client'

import { useEffect, useState } from 'react'
import { renderMermaid } from '@/lib/mermaid/render'

/* Client-side Mermaid render for the DSL family's preview mode.
   The shared renderer owns Mermaid's global init/render/cleanup critical section. */

export default function MermaidPreview({ source }: { source: string }) {
  const [svg, setSvg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    let alive = true
    const timer = setTimeout(async () => {
      const dark = document.documentElement.classList.contains('dark')
      const result = await renderMermaid(source.trim() || 'graph TD\n  empty[ ]', {
        theme: dark ? 'dark' : 'light',
      })
      if (!alive) return
      if (result.ok) {
        setSvg(result.svg)
        setErr('')
      } else {
        setSvg('')
        setErr(result.error)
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
