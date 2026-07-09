import DOMPurify from 'dompurify'

const XLINK_NS = 'http://www.w3.org/1999/xlink'

function isInternalHref(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed === '' || trimmed.startsWith('#')) return true
  return /^data:image\/(?:png|gif|jpe?g|webp);/i.test(trimmed)
}

function stripExternalLinks(svg: string): string {
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') return svg

  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  if (doc.querySelector('parsererror')) return svg

  doc.querySelectorAll('[href], [xlink\\:href]').forEach((el) => {
    const href = el.getAttribute('href')
    if (href != null && !isInternalHref(href)) el.removeAttribute('href')

    const xlinkHref = el.getAttribute('xlink:href') ?? el.getAttributeNS(XLINK_NS, 'href')
    if (xlinkHref != null && !isInternalHref(xlinkHref)) {
      el.removeAttribute('xlink:href')
      el.removeAttributeNS(XLINK_NS, 'href')
    }
  })

  return new XMLSerializer().serializeToString(doc.documentElement)
}

export function sanitizeSvg(svg: string): string {
  if (!svg.trim()) return ''

  const sanitized = DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_ATTR: ['data-cell-id'],
  })

  return stripExternalLinks(String(sanitized))
}

export function sanitizeDrawioSvg(svg: string): string {
  return sanitizeSvg(svg)
}
