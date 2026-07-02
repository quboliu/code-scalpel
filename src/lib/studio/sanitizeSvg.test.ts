import { describe, expect, it } from 'vitest'

import { sanitizeDrawioSvg } from './sanitizeSvg'

describe('sanitizeDrawioSvg', () => {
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

    const clean = sanitizeDrawioSvg(dirty)

    expect(clean).toContain('data-cell-id="opt"')
    expect(clean).not.toMatch(/<script/i)
    expect(clean).not.toMatch(/onclick/i)
    expect(clean).not.toMatch(/javascript:/i)
    expect(clean).not.toContain('https://example.com/out.svg')
  })
})
