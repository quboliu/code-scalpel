import type { JSONContent } from '@tiptap/core'

/**
 * Parse a Markdown string into a minimal Tiptap JSON document.
 *
 * This is a lightweight parser that covers common Markdown constructs for
 * importing existing template_body content. For full fidelity, the Tiptap
 * editor itself can parse Markdown via its built-in paste handler — this
 * function is primarily for initial data migration and programmatic import.
 */
export function parseMarkdownToJSON(markdown: string): JSONContent {
  const lines = markdown.split('\n')
  const content: JSONContent[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    // Empty line — skip
    if (line.trim() === '') {
      i++
      continue
    }

    // Heading
    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/)
    if (headingMatch) {
      content.push({
        type: 'heading',
        attrs: { level: headingMatch[1].length },
        content: parseInlineContent(headingMatch[2]),
      })
      i++
      continue
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      content.push({ type: 'horizontalRule' })
      i++
      continue
    }

    // Fenced code block
    const codeMatch = line.match(/^```(\w*)$/)
    if (codeMatch) {
      const language = codeMatch[1] || ''
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i])
        i++
      }
      i++ // skip closing ```
      content.push({
        type: 'codeBlock',
        attrs: { language },
        content: [{ type: 'text', text: codeLines.join('\n') }],
      })
      continue
    }

    // Blockquote
    if (line.startsWith('> ')) {
      const quoteLines: string[] = []
      while (i < lines.length && (lines[i].startsWith('> ') || lines[i] === '>')) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''))
        i++
      }
      const quoteContent = parseMarkdownToJSON(quoteLines.join('\n'))
      content.push({
        type: 'blockquote',
        content: quoteContent.content || [],
      })
      continue
    }

    // Unordered list
    if (/^\s*[-*+]\s/.test(line)) {
      const items: JSONContent[] = []
      while (i < lines.length && /^\s*[-*+]\s/.test(lines[i])) {
        const text = lines[i].replace(/^\s*[-*+]\s/, '')

        // Check for task list
        const taskMatch = text.match(/^\[([ x])\]\s(.*)$/)
        if (taskMatch) {
          items.push({
            type: 'taskItem',
            attrs: { checked: taskMatch[1] === 'x' },
            content: [{ type: 'paragraph', content: parseInlineContent(taskMatch[2]) }],
          })
        } else {
          items.push({
            type: 'listItem',
            content: [{ type: 'paragraph', content: parseInlineContent(text) }],
          })
        }
        i++
      }

      const hasTask = items.some((item) => item.type === 'taskItem')
      content.push({
        type: hasTask ? 'taskList' : 'bulletList',
        content: items,
      })
      continue
    }

    // Ordered list
    if (/^\s*\d+\.\s/.test(line)) {
      const items: JSONContent[] = []
      while (i < lines.length && /^\s*\d+\.\s/.test(lines[i])) {
        const text = lines[i].replace(/^\s*\d+\.\s/, '')
        items.push({
          type: 'listItem',
          content: [{ type: 'paragraph', content: parseInlineContent(text) }],
        })
        i++
      }
      content.push({ type: 'orderedList', content: items })
      continue
    }

    // Image
    const imgMatch = line.match(/^!\[([^\]]*)\]\(([^)]+)\)$/)
    if (imgMatch) {
      content.push({
        type: 'image',
        attrs: { src: imgMatch[2], alt: imgMatch[1] },
      })
      i++
      continue
    }

    // Table
    if (line.includes('|') && lines[i + 1]?.match(/^\s*\|?\s*-{3,}/)) {
      const tableRows: JSONContent[] = []
      while (i < lines.length && lines[i].includes('|')) {
        const rowLine = lines[i].trim()
        // Skip separator row
        if (rowLine.match(/^\|?\s*[-:]+(\s*\|\s*[-:]+)*\s*\|?$/)) {
          i++
          continue
        }
        const cells = rowLine
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim())

        const isHeader = tableRows.length === 0
        tableRows.push({
          type: 'tableRow',
          content: cells.map((cell) => ({
            type: isHeader ? 'tableHeader' : 'tableCell',
            content: [{ type: 'paragraph', content: parseInlineContent(cell) }],
          })),
        })
        i++
      }
      content.push({ type: 'table', content: tableRows })
      continue
    }

    // Default: paragraph (collect consecutive non-empty lines)
    const paraLines: string[] = []
    while (i < lines.length && lines[i].trim() !== '' && !isBlockStart(lines[i])) {
      paraLines.push(lines[i])
      i++
    }
    if (paraLines.length > 0) {
      content.push({
        type: 'paragraph',
        content: parseInlineContent(paraLines.join(' ')),
      })
    }
  }

  return { type: 'doc', content }
}

function isBlockStart(line: string): boolean {
  return (
    /^#{1,6}\s/.test(line) ||
    /^(-{3,}|\*{3,}|_{3,})$/.test(line.trim()) ||
    line.startsWith('```') ||
    line.startsWith('> ') ||
    /^\s*[-*+]\s/.test(line) ||
    /^\s*\d+\.\s/.test(line) ||
    /^!\[/.test(line)
  )
}

function parseInlineContent(text: string): JSONContent[] {
  if (!text) return [{ type: 'text', text: '' }]

  const nodes: JSONContent[] = []
  // Simple regex-based inline parser for bold, italic, code, links, strikethrough
  const regex = /(\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`|\[([^\]]+)\]\(([^)]+)\)|~~(.+?)~~|\[\[(.+?)\]\])/g

  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(text)) !== null) {
    // Add text before match
    if (match.index > lastIndex) {
      nodes.push({ type: 'text', text: text.slice(lastIndex, match.index) })
    }

    if (match[2]) {
      // Bold
      nodes.push({ type: 'text', marks: [{ type: 'bold' }], text: match[2] })
    } else if (match[3]) {
      // Italic
      nodes.push({ type: 'text', marks: [{ type: 'italic' }], text: match[3] })
    } else if (match[4]) {
      // Code
      nodes.push({ type: 'text', marks: [{ type: 'code' }], text: match[4] })
    } else if (match[5] && match[6]) {
      // Link
      nodes.push({ type: 'text', marks: [{ type: 'link', attrs: { href: match[6] } }], text: match[5] })
    } else if (match[7]) {
      // Strikethrough
      nodes.push({ type: 'text', marks: [{ type: 'strike' }], text: match[7] })
    } else if (match[8]) {
      // Double bracket link [[title]]
      nodes.push({ type: 'text', text: `[[${match[8]}]]` })
    }

    lastIndex = match.index + match[0].length
  }

  // Remaining text
  if (lastIndex < text.length) {
    nodes.push({ type: 'text', text: text.slice(lastIndex) })
  }

  return nodes.length > 0 ? nodes : [{ type: 'text', text }]
}
