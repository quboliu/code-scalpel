'use client'

import { useEffect, useRef } from 'react'

/* Markmap (markdown → mind map) preview for the DSL family's 预览 mode, via the bundled
   markmap-lib + markmap-view. The "source" of a markmap file is a Markdown outline.
   Dynamically imported (touches the DOM), debounced; the Markmap instance is created once
   then fed new data on change. */

export default function MarkmapPreview({ source }: { source: string }) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const mmRef = useRef<any>(null)

  useEffect(() => {
    let alive = true
    const timer = setTimeout(async () => {
      const [{ Transformer }, { Markmap }] = await Promise.all([import('markmap-lib'), import('markmap-view')])
      if (!alive || !svgRef.current) return
      const { root } = new Transformer().transform(source && source.trim() ? source : '# Blank mind map')
      if (!mmRef.current) {
        mmRef.current = Markmap.create(svgRef.current, undefined, root)
        // Only auto-fit the very first time this instance renders content. Calling fit()
        // on every subsequent setData() would reset the user's pan/zoom on every edit —
        // the same class of "AI/source edit resets view state" bug fixed for drawio/excalidraw.
        mmRef.current.fit()
      } else {
        mmRef.current.setData(root)
      }
    }, 250)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [source])

  useEffect(
    () => () => {
      mmRef.current?.destroy?.()
      mmRef.current = null
    },
    [],
  )

  return <svg ref={svgRef} className="h-full w-full" />
}
