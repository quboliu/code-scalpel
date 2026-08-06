'use client'

/**
 * MarkdownView — Doc Studio "Reading mode" renderer.
 *
 * Renders Markdown into a read-only, `.hf-markdown`-styled finished view
 * (the same typography AND code-highlighting engine as code-scalpel's
 * Codesets Profile page — see app/globals.css + the Prism setup below, both
 * ported to match `src/components/doc-collection/MarkdownView.tsx` exactly:
 * `prism-react-renderer` + `themes.github`, not rehype-highlight/highlight.js,
 * so fenced-code token colours are byte-identical, not just "similar"). Built
 * on the MIT render stack already installed:
 *   react-markdown · remark-gfm · remark-math · rehype-katex · prism-react-renderer · katex
 *
 * Safety: raw HTML is NOT rendered (we deliberately do not use rehype-raw),
 * so untrusted Markdown cannot inject markup → no XSS surface.
 *
 * Custom (dependency-free, original) extensions — v1 has no equivalent, kept
 * as v2-original additions:
 *   - Callouts:  `> [!note] Title` → coloured panel w/ icon + title
 *                (note · tip · warning · danger · info)
 *   - Wikilinks: `[[Page]]` / `[[Page|alias]]` → styled link
 *   - Tags:      `#tag` → pill
 *   - Code fences get a language label badge.
 *
 * Styling lives in app/globals.css (the `.hf-markdown` family + the `.cs-*` classes).
 */

import React from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import { Highlight, Prism, themes } from 'prism-react-renderer'
import { visit } from 'unist-util-visit'
import {
  Pencil,
  Info,
  Lightbulb,
  AlertTriangle,
  Flame,
  type LucideIcon,
} from 'lucide-react'
import type { Plugin } from 'unified'
import type { Root as HastRoot, Element as HastElement } from 'hast'
import type { Root as MdastRoot } from 'mdast'

import { useMemo } from 'react'
import { createHeadingId, extractMarkdownHeadings } from '@/lib/studio/markdownHeadings'
import { markdownSurfaceClassName } from '@/lib/studio/markdownSurface'
import type { MarkdownLineSpacing, MarkdownTypography } from '@/lib/studio/readerPreferences'

import 'katex/dist/katex.min.css'

/* ────────────────────────────────────────────────────────────────────────
 * Fenced-code highlighting — ported verbatim (alias table + language
 * whitelist + normalizer) from code-scalpel's MarkdownView.tsx so
 * `prism-react-renderer`'s themes.github assigns the exact same token colour
 * to the exact same language as the reference page.
 * ──────────────────────────────────────────────────────────────────────── */

const PRISM_LANGUAGE_ALIASES: Record<string, string> = {
  cc: 'cpp',
  conf: 'ini',
  cxx: 'cpp',
  dockerfile: 'docker',
  env: 'ini',
  fs: 'fsharp',
  h: 'c',
  hpp: 'cpp',
  htm: 'markup',
  html: 'markup',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  md: 'markdown',
  mdx: 'markdown',
  plist: 'markup',
  ps1: 'powershell',
  py: 'python',
  rb: 'ruby',
  rs: 'rust',
  sh: 'bash',
  shell: 'bash',
  text: 'text',
  plaintext: 'text',
  txt: 'text',
  ts: 'typescript',
  yml: 'yaml',
}

function loadPrismLanguages() {
  const globalObject = globalThis as typeof globalThis & { Prism?: typeof Prism }
  globalObject.Prism = Prism
  try {
    require('prismjs/components/prism-apacheconf')
    require('prismjs/components/prism-applescript')
    require('prismjs/components/prism-clike')
    require('prismjs/components/prism-c')
    require('prismjs/components/prism-cpp')
    require('prismjs/components/prism-arduino')
    require('prismjs/components/prism-bash')
    require('prismjs/components/prism-batch')
    require('prismjs/components/prism-csharp')
    require('prismjs/components/prism-cmake')
    require('prismjs/components/prism-markup')
    require('prismjs/components/prism-css')
    require('prismjs/components/prism-scss')
    require('prismjs/components/prism-sass')
    require('prismjs/components/prism-less')
    require('prismjs/components/prism-dart')
    require('prismjs/components/prism-diff')
    require('prismjs/components/prism-docker')
    require('prismjs/components/prism-elixir')
    require('prismjs/components/prism-erlang')
    require('prismjs/components/prism-fsharp')
    require('prismjs/components/prism-go')
    require('prismjs/components/prism-yaml')
    require('prismjs/components/prism-markdown')
    require('prismjs/components/prism-graphql')
    require('prismjs/components/prism-groovy')
    require('prismjs/components/prism-haskell')
    require('prismjs/components/prism-regex')
    require('prismjs/components/prism-javascript')
    require('prismjs/components/prism-json')
    require('prismjs/components/prism-http')
    require('prismjs/components/prism-ini')
    require('prismjs/components/prism-java')
    require('prismjs/components/prism-json5')
    require('prismjs/components/prism-jsonp')
    require('prismjs/components/prism-markup-templating')
    require('prismjs/components/prism-php')
    require('prismjs/components/prism-javadoclike')
    require('prismjs/components/prism-sql')
    require('prismjs/components/prism-typescript')
    require('prismjs/components/prism-jsdoc')
    require('prismjs/components/prism-jsx')
    require('prismjs/components/prism-kotlin')
    require('prismjs/components/prism-latex')
    require('prismjs/components/prism-lua')
    require('prismjs/components/prism-makefile')
    require('prismjs/components/prism-nginx')
    require('prismjs/components/prism-objectivec')
    require('prismjs/components/prism-perl')
    require('prismjs/components/prism-powershell')
    require('prismjs/components/prism-protobuf')
    require('prismjs/components/prism-python')
    require('prismjs/components/prism-r')
    require('prismjs/components/prism-ruby')
    require('prismjs/components/prism-rust')
    require('prismjs/components/prism-scala')
    require('prismjs/components/prism-scheme')
    require('prismjs/components/prism-solidity')
    require('prismjs/components/prism-swift')
    require('prismjs/components/prism-toml')
    require('prismjs/components/prism-tsx')
    require('prismjs/components/prism-vim')
    require('prismjs/components/prism-wasm')
  } catch {
    // The base prism-react-renderer bundle still highlights common web languages.
  }
}

loadPrismLanguages()

function normalizePrismLanguage(language: string | null) {
  const normalized = (language || 'text').replace(/^language-/, '').replace(/^\./, '').toLowerCase()
  const aliased = PRISM_LANGUAGE_ALIASES[normalized] || normalized
  return Prism.languages[aliased] ? aliased : 'text'
}

/* ────────────────────────────────────────────────────────────────────────
 * remark plugin: wikilinks `[[Page|alias]]` + tags `#tag`
 *
 * Operates on mdast text nodes only — inline code / fenced code are separate
 * node types and are therefore never touched. We also skip headings and link
 * labels so a `#` in a heading or a `[[ ]]` inside a real link is left alone.
 * ──────────────────────────────────────────────────────────────────────── */

// Either a wikilink `[[target|alias]]` OR a `#tag` preceded by a word boundary.
// Group 3 captures the leading boundary char (start-of-string is the empty
// alternation) so we can re-emit it as text — avoids a lookbehind, which would
// throw a SyntaxError at module-load on older JS engines.
const WIKI_TAG =
  /\[\[\s*([^\]|\n]+?)\s*(?:\|\s*([^\]\n]+?)\s*)?\]\]|(^|[\s(])#([A-Za-z][\w/-]*)/g

function tokenizeWikiTag(value: string): unknown[] {
  const out: unknown[] = []
  let last = 0
  let m: RegExpExecArray | null
  WIKI_TAG.lastIndex = 0
  while ((m = WIKI_TAG.exec(value))) {
    if (m[1] !== undefined) {
      // wikilink
      if (m.index > last) out.push({ type: 'text', value: value.slice(last, m.index) })
      const target = m[1].trim()
      const label = (m[2] ?? m[1]).trim()
      out.push({
        type: 'wikilink',
        data: {
          hName: 'a',
          hProperties: { className: ['cs-wikilink'], dataWikilink: target },
        },
        children: [{ type: 'text', value: label }],
      })
    } else {
      // tag — m[3] is the boundary char (kept as text), m[4] is the tag name
      const boundary = m[3]
      const tag = m[4]
      const tagStart = m.index + boundary.length
      if (tagStart > last) out.push({ type: 'text', value: value.slice(last, tagStart) })
      out.push({
        type: 'tag',
        data: {
          hName: 'span',
          hProperties: { className: ['cs-tag'], dataTag: tag },
        },
        children: [{ type: 'text', value: `#${tag}` }],
      })
    }
    last = m.index + m[0].length
  }
  if (out.length === 0) return [{ type: 'text', value }]
  if (last < value.length) out.push({ type: 'text', value: value.slice(last) })
  return out
}

const remarkWikiTag: Plugin<[], MdastRoot> = () => (tree) => {
  visit(tree, 'text', (node, index, parent) => {
    if (!parent || typeof index !== 'number') return
    const pt = (parent as { type: string }).type
    if (pt === 'heading' || pt === 'link' || pt === 'linkReference') return
    const nodes = tokenizeWikiTag(node.value)
    if (nodes.length === 1 && (nodes[0] as { type: string }).type === 'text') return
    ;(parent.children as unknown[]).splice(index, 1, ...nodes)
    // Resume after the inserted run so we never re-scan generated nodes.
    return index + nodes.length
  })
}

/* ────────────────────────────────────────────────────────────────────────
 * rehype plugin: Obsidian-style callouts.
 *
 * Detects a blockquote whose first paragraph opens with `[!type] Title`,
 * strips that marker line, and tags the blockquote with `data-callout` /
 * `data-callout-title`. The actual panel chrome (icon + colour) is rendered
 * by the `blockquote` component below.
 * ──────────────────────────────────────────────────────────────────────── */

const CALLOUT_TYPES = new Set(['note', 'tip', 'warning', 'danger', 'info'])
const CALLOUT_MARKER = /^\[!([A-Za-z]+)\]\s?(.*)$/

const rehypeCallouts: Plugin<[], HastRoot> = () => (tree) => {
  visit(tree, 'element', (node) => {
    if (node.tagName !== 'blockquote') return
    const p = node.children.find(
      (c): c is HastElement => c.type === 'element' && c.tagName === 'p',
    )
    if (!p) return
    const first = p.children[0]
    if (!first || first.type !== 'text') return

    const nl = first.value.indexOf('\n')
    const firstLine = nl === -1 ? first.value : first.value.slice(0, nl)
    const match = firstLine.match(CALLOUT_MARKER)
    if (!match) return

    const raw = match[1].toLowerCase()
    const type = CALLOUT_TYPES.has(raw) ? raw : 'note'
    const title = match[2].trim()

    // Remove the marker line; keep whatever body followed on later lines.
    first.value = nl === -1 ? '' : first.value.slice(nl + 1)
    if (first.value === '') {
      p.children.shift()
      if (p.children.length === 0) {
        node.children = node.children.filter((c) => c !== p)
      }
    }

    node.properties = node.properties ?? {}
    node.properties.className = ['cs-callout']
    node.properties.dataCallout = type
    node.properties.dataCalloutTitle = title
  })
}

/* ──────────────────────────────────────────────────────────────────────── */

/** Extract the raw source text out of a hast <code> node's children (fenced-block source). */
function extractHastText(node: HastElement | undefined): string {
  if (!node) return ''
  let out = ''
  for (const child of node.children) {
    if (child.type === 'text') out += child.value
    else if (child.type === 'element') out += extractHastText(child)
  }
  return out
}

const CALLOUT_ICONS: Record<string, LucideIcon> = {
  note: Pencil,
  info: Info,
  tip: Lightbulb,
  warning: AlertTriangle,
  danger: Flame,
}
const CALLOUT_DEFAULT_TITLE: Record<string, string> = {
  note: 'Note',
  info: 'Info',
  tip: 'Tip',
  warning: 'Warning',
  danger: 'Danger',
}

const components: Components = {
  // External links open in a new tab; internal anchors and wikilinks (no href)
  // keep default behaviour.
  a({ node, href, children, ...props }) {
    const external = !!href && /^https?:\/\//i.test(href)
    return external ? (
      <a href={href} target="_blank" rel="noreferrer noopener" {...props}>
        {children}
      </a>
    ) : (
      <a href={href} {...props}>
        {children}
      </a>
    )
  },

  img({ node, ...props }) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img loading="lazy" decoding="async" {...props} alt={props.alt ?? ''} />
  },

  // Fenced code: highlighted via prism-react-renderer (themes.github), same
  // engine + per-line markup as code-scalpel's SyntaxHighlightedCodeBlock.
  // The floating language badge (.cs-code-lang) is a v2-original addition on top.
  pre({ node }) {
    const codeEl = node?.children?.find(
      (c): c is HastElement => c.type === 'element' && c.tagName === 'code',
    )
    const cls = codeEl?.properties?.className
    let lang = ''
    if (Array.isArray(cls)) {
      const hit = cls.find(
        (c): c is string => typeof c === 'string' && c.startsWith('language-'),
      )
      if (hit) lang = hit.slice('language-'.length)
    }
    const source = extractHastText(codeEl).replace(/\n$/, '')
    const resolvedLanguage = normalizePrismLanguage(lang || null)
    return (
      <div className="cs-codeblock">
        {lang ? <span className="cs-code-lang">{lang}</span> : null}
        <Highlight code={source} language={resolvedLanguage} theme={themes.github}>
          {({ className, style, tokens, getLineProps, getTokenProps }) => {
            const highlightStyle = { ...style }
            delete highlightStyle.background
            delete highlightStyle.backgroundColor
            delete highlightStyle.color
            return (
              <pre className={['markdown-code-block', className].join(' ')} style={highlightStyle} data-language={resolvedLanguage}>
                <code className={['markdown-code-lines', `language-${resolvedLanguage}`].join(' ')}>
                  {tokens.map((line, lineIndex) => (
                    <span key={lineIndex} {...getLineProps({ line, className: 'markdown-code-line' })}>
                      {line.length > 0
                        ? line.map((token, tokenIndex) => <span key={tokenIndex} {...getTokenProps({ token })} />)
                        : ' '}
                    </span>
                  ))}
                </code>
              </pre>
            )
          }}
        </Highlight>
      </div>
    )
  },

  // Either a real quote or, when tagged by rehypeCallouts, a callout panel.
  blockquote({ node, children, ...props }) {
    const type = node?.properties?.dataCallout as string | undefined
    if (!type) return <blockquote {...props}>{children}</blockquote>
    const title =
      (node?.properties?.dataCalloutTitle as string) || CALLOUT_DEFAULT_TITLE[type] || 'Note'
    const Icon = CALLOUT_ICONS[type] ?? Pencil
    return (
      <div className="cs-callout" data-callout={type}>
        <div className="cs-callout-title">
          <Icon className="cs-callout-icon" aria-hidden="true" />
          <span>{title}</span>
        </div>
        <div className="cs-callout-body">{children}</div>
      </div>
    )
  },
}

const REMARK_PLUGINS = [remarkGfm, remarkMath, remarkWikiTag]
const REHYPE_PLUGINS = [rehypeKatex, rehypeCallouts] as const

type HeadingTag = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'

/** Build h1..h6 renderers that stamp a stable id so MarkdownOutline can scroll-sync + jump.
    The id is looked up DETERMINISTICALLY by the heading's source line (hast
    node.position.start.line → idByLine, built once from extractMarkdownHeadings). This must
    NOT increment a shared counter in render: React re-invokes render (dev StrictMode double
    render), and a mutating createHeadingId would then append -1/-2 suffixes that no longer
    match the outline's ids. Line lookup is idempotent across re-renders. */
function headingComponents(idByLine: Map<number, string>, prefix: string): Partial<Components> {
  const fallbackCounts: Record<string, number> = {}
  const make = (tag: HeadingTag) => {
    const Heading = ({ node, children, ...props }: { node?: HastElement; children?: React.ReactNode }) => {
      const line = node?.position?.start?.line
      const id =
        (line != null ? idByLine.get(line) : undefined) ?? createHeadingId(extractHastText(node), fallbackCounts, prefix)
      return React.createElement(tag, { ...(props as any), id }, children)
    }
    return Heading
  }
  return { h1: make('h1'), h2: make('h2'), h3: make('h3'), h4: make('h4'), h5: make('h5'), h6: make('h6') }
}

export function MarkdownView({
  markdown,
  className,
  typography = 'default',
  lineSpacing = 'normal',
  smallText = false,
  fullWidth = false,
  headingAnchors = false,
  headingIdPrefix = '',
}: {
  markdown: string
  className?: string
  typography?: MarkdownTypography
  lineSpacing?: MarkdownLineSpacing
  smallText?: boolean
  fullWidth?: boolean
  headingAnchors?: boolean
  headingIdPrefix?: string
}): JSX.Element {
  const surfaceClass = markdownSurfaceClassName({ typography, lineSpacing, smallText, fullWidth, className })
  const idByLine = useMemo(() => {
    if (!headingAnchors) return new Map<number, string>()
    // key by 1-based source line to match hast node.position.start.line
    return new Map(extractMarkdownHeadings(markdown, headingIdPrefix).map((h) => [h.line + 1, h.id]))
  }, [headingAnchors, markdown, headingIdPrefix])
  const mergedComponents: Components = headingAnchors
    ? { ...components, ...headingComponents(idByLine, headingIdPrefix) }
    : components
  return (
    <div className={surfaceClass}>
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS as any}
        components={mergedComponents}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  )
}

export default MarkdownView
