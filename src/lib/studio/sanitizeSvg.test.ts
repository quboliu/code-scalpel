import { describe, expect, it } from 'vitest'

import { sanitizeDrawioSvg, sanitizeSvg } from './sanitizeSvg'

describe('sanitizeSvg', () => {
  it('keeps data-cell-id and strips script, event handlers, javascript URLs, and external links', () => {
    const dirty = `
      <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
        <script>alert(1)</script>
        <g data-cell-id="opt" onclick="alert(2)">
          <a href="javascript:alert(3)" xlink:href="https://example.com/out.svg">
            <text>Optimizer</text>
          </a>
          <use href="#safe-local"/>
        </g>
      </svg>
    `

    const clean = sanitizeSvg(dirty)

    expect(clean).toContain('data-cell-id="opt"')
    expect(clean).not.toMatch(/<script/i)
    expect(clean).not.toMatch(/onclick/i)
    expect(clean).not.toMatch(/javascript:/i)
    expect(clean).not.toContain('https://example.com/out.svg')
  })

  it('keeps safe SVG structure while removing external image hrefs', () => {
    const clean = sanitizeSvg(`
      <svg xmlns="http://www.w3.org/2000/svg">
        <defs><marker id="arrow"><path d="M0 0L4 4"/></marker></defs>
        <image href="http://evil.example/pixel.png" />
        <path marker-end="url(#arrow)" d="M0 0L4 4" />
        <text>Safe</text>
      </svg>
    `)

    expect(clean).toContain('<text>Safe</text>')
    expect(clean).toContain('marker-end="url(#arrow)"')
    expect(clean).not.toContain('http://evil.example')
  })
})

describe('sanitizeDrawioSvg', () => {
  it('keeps the draw.io compatibility export', () => {
    expect(sanitizeDrawioSvg('<svg><g data-cell-id="a"/></svg>')).toContain('data-cell-id="a"')
  })
})
