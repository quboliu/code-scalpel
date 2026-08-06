/**
 * Replacement widgets used by the Live Preview decorations.
 *
 * Every widget is a `WidgetType` with a proper `eq()` so CodeMirror can reuse
 * DOM across rebuilds (important — we rebuild on every selection change).
 * Math uses KaTeX's pure `renderToString` (no DOM access), so it is safe to
 * construct on the server; the HTML is only mounted on the client in `toDOM`.
 *
 * Original implementation.
 */
import { EditorView, WidgetType } from '@codemirror/view'
import katex from 'katex'

/* ───────────────────────── inline bullet ───────────────────────── */

export class BulletWidget extends WidgetType {
  eq(): boolean {
    return true
  }
  toDOM(): HTMLElement {
    const el = document.createElement('span')
    el.className = 'cm-lp-bullet'
    el.textContent = '•'
    return el
  }
}

/* ───────────────────────── task checkbox ───────────────────────── */

export class CheckboxWidget extends WidgetType {
  constructor(readonly checked: boolean) {
    super()
  }
  eq(other: CheckboxWidget): boolean {
    return other.checked === this.checked
  }
  toDOM(view: EditorView): HTMLElement {
    const box = document.createElement('span')
    box.className = 'cm-lp-checkbox' + (this.checked ? ' cm-lp-checkbox-on' : '')
    box.setAttribute('role', 'checkbox')
    box.setAttribute('aria-checked', String(this.checked))
    box.innerHTML = this.checked ? CHECK_SVG : ''
    box.addEventListener('mousedown', (e) => {
      e.preventDefault()
      toggleTaskAt(view, box)
    })
    return box
  }
  ignoreEvent(): boolean {
    return true
  }
}

/** Flip `[ ]` ↔ `[x]` on the document line the checkbox belongs to. */
function toggleTaskAt(view: EditorView, el: HTMLElement): void {
  const pos = view.posAtDOM(el)
  const line = view.state.doc.lineAt(pos)
  const m = /\[([ xX])\]/.exec(line.text)
  if (!m) return
  const at = line.from + m.index + 1
  const next = m[1] === ' ' ? 'x' : ' '
  view.dispatch({ changes: { from: at, to: at + 1, insert: next } })
}

/* ───────────────────────── image ───────────────────────── */

export class ImageWidget extends WidgetType {
  constructor(readonly url: string, readonly alt: string) {
    super()
  }
  eq(other: ImageWidget): boolean {
    return other.url === this.url && other.alt === this.alt
  }
  toDOM(): HTMLElement {
    const img = document.createElement('img')
    img.className = 'cm-lp-img'
    img.src = this.url
    img.alt = this.alt
    img.loading = 'lazy'
    return img
  }
}

/* ───────────────────────── horizontal rule ───────────────────────── */

export class HrWidget extends WidgetType {
  eq(): boolean {
    return true
  }
  toDOM(): HTMLElement {
    const el = document.createElement('span')
    el.className = 'cm-lp-hr'
    return el
  }
}

/* ───────────────────────── code‑fence language pill ───────────────────────── */

export class LangPillWidget extends WidgetType {
  constructor(readonly lang: string) {
    super()
  }
  eq(other: LangPillWidget): boolean {
    return other.lang === this.lang
  }
  toDOM(): HTMLElement {
    const el = document.createElement('span')
    el.className = 'cm-lp-cb-lang'
    el.textContent = this.lang || 'code'
    return el
  }
}

/* ───────────────────────── math (KaTeX) ───────────────────────── */

export class MathWidget extends WidgetType {
  constructor(readonly tex: string, readonly display: boolean) {
    super()
  }
  eq(other: MathWidget): boolean {
    return other.tex === this.tex && other.display === this.display
  }
  toDOM(): HTMLElement {
    const wrap = document.createElement(this.display ? 'div' : 'span')
    wrap.className = this.display ? 'cm-lp-math cm-lp-math-block' : 'cm-lp-math cm-lp-math-inline'
    try {
      wrap.innerHTML = katex.renderToString(this.tex, {
        displayMode: this.display,
        throwOnError: false,
        output: 'html',
      })
    } catch {
      wrap.classList.add('cm-lp-math-error')
      wrap.textContent = this.tex
    }
    return wrap
  }
}

/* ───────────────────────── wikilink ───────────────────────── */

export class WikilinkWidget extends WidgetType {
  constructor(readonly target: string, readonly label: string) {
    super()
  }
  eq(other: WikilinkWidget): boolean {
    return other.target === this.target && other.label === this.label
  }
  toDOM(): HTMLElement {
    const el = document.createElement('span')
    el.className = 'cm-lp-wikilink'
    el.textContent = this.label
    el.setAttribute('data-href', this.target)
    el.title = this.target
    return el
  }
}

/* ───────────────────────── callout title ───────────────────────── */

export class CalloutTitleWidget extends WidgetType {
  constructor(readonly kind: string, readonly title: string) {
    super()
  }
  eq(other: CalloutTitleWidget): boolean {
    return other.kind === this.kind && other.title === this.title
  }
  toDOM(): HTMLElement {
    const wrap = document.createElement('span')
    wrap.className = 'cm-lp-callout-title'
    const icon = document.createElement('span')
    icon.className = 'cm-lp-callout-icon'
    icon.innerHTML = CALLOUT_ICON[this.kind] ?? CALLOUT_ICON.note
    const label = document.createElement('span')
    label.className = 'cm-lp-callout-label'
    label.textContent = this.title || CALLOUT_LABEL[this.kind] || cap(this.kind)
    wrap.append(icon, label)
    return wrap
  }
}

/* ───────────────────────── table ───────────────────────── */

export type TableAlign = 'left' | 'center' | 'right' | null

export class TableWidget extends WidgetType {
  private readonly sig: string
  constructor(
    readonly header: string[],
    readonly aligns: TableAlign[],
    readonly body: string[][],
  ) {
    super()
    this.sig = JSON.stringify([header, aligns, body])
  }
  eq(other: TableWidget): boolean {
    return other.sig === this.sig
  }
  toDOM(): HTMLElement {
    const table = document.createElement('table')
    table.className = 'cm-lp-table'
    const thead = document.createElement('thead')
    const hr = document.createElement('tr')
    this.header.forEach((cell, i) => {
      const th = document.createElement('th')
      applyText(th, cell)
      if (this.aligns[i]) th.style.textAlign = this.aligns[i] as string
      hr.appendChild(th)
    })
    thead.appendChild(hr)
    const tbody = document.createElement('tbody')
    for (const row of this.body) {
      const tr = document.createElement('tr')
      for (let i = 0; i < this.header.length; i++) {
        const td = document.createElement('td')
        applyText(td, row[i] ?? '')
        if (this.aligns[i]) td.style.textAlign = this.aligns[i] as string
        tr.appendChild(td)
      }
      tbody.appendChild(tr)
    }
    table.append(thead, tbody)
    return table
  }
}

/**
 * Minimal inline rendering for table cells: bold / italic / code / links.
 * Intentionally tiny — full inline markdown inside cells is out of scope.
 */
function applyText(el: HTMLElement, raw: string): void {
  let html = escapeHtml(raw)
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>')
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  html = html.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
  html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" rel="noreferrer">$1</a>')
  el.innerHTML = html
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/* ───────────────────────── icon / label tables ───────────────────────── */

const CHECK_SVG =
  '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M6.5 11.2 3.3 8l1.1-1.1 2.1 2.1 4.9-4.9L12.6 5z"/></svg>'

function svg(path: string): string {
  return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`
}

const CALLOUT_ICON: Record<string, string> = {
  note: svg('<path d="M12 8h.01M11 12h1v4h1"/><circle cx="12" cy="12" r="9"/>'),
  info: svg('<path d="M12 8h.01M11 12h1v4h1"/><circle cx="12" cy="12" r="9"/>'),
  tip: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.3 1 2.5h6c0-1.2.2-1.7 1-2.5A6 6 0 0 0 12 3z"/>'),
  warning: svg('<path d="M12 9v4M12 17h.01M10.3 4 2.4 18a1.8 1.8 0 0 0 1.6 2.7h16a1.8 1.8 0 0 0 1.6-2.7L13.7 4a1.9 1.9 0 0 0-3.4 0z"/>'),
  danger: svg('<path d="M12 9v4M12 17h.01"/><circle cx="12" cy="12" r="9"/>'),
  success: svg('<path d="M20 6 9 17l-5-5"/>'),
}

const CALLOUT_LABEL: Record<string, string> = {
  note: 'Note',
  info: 'Info',
  tip: 'Tip',
  warning: 'Warning',
  danger: 'Danger',
  success: 'Success',
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s
}
