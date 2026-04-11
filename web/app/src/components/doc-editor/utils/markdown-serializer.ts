import type { JSONContent } from '@tiptap/core'

/**
 * Serialize Tiptap JSON document to Markdown string.
 * Handles standard Tiptap nodes + custom nodes (docLink, codeEmbed, callout, extractionBlock).
 */
export function serializeToMarkdown(doc: JSONContent): string {
  if (!doc.content) return ''
  return doc.content.map((node) => serializeNode(node, 0)).join('\n\n')
}

function serializeNode(node: JSONContent, depth: number): string {
  switch (node.type) {
    case 'heading':
      return `${'#'.repeat(node.attrs?.level || 1)} ${serializeInline(node.content)}`

    case 'paragraph':
      return serializeInline(node.content)

    case 'bulletList':
      return (node.content || [])
        .map((item) => serializeListItem(item, depth, '- '))
        .join('\n')

    case 'orderedList':
      return (node.content || [])
        .map((item, i) => serializeListItem(item, depth, `${i + 1}. `))
        .join('\n')

    case 'taskList':
      return (node.content || [])
        .map((item) => {
          const checked = item.attrs?.checked ? '[x]' : '[ ]'
          return serializeListItem(item, depth, `- ${checked} `)
        })
        .join('\n')

    case 'listItem':
    case 'taskItem':
      return (node.content || []).map((child) => serializeNode(child, depth)).join('\n')

    case 'blockquote':
      return (node.content || [])
        .map((child) => `> ${serializeNode(child, depth)}`)
        .join('\n> \n')

    case 'codeBlock': {
      const lang = node.attrs?.language || ''
      const code = node.content?.map((c) => c.text || '').join('') || ''
      return `\`\`\`${lang}\n${code}\n\`\`\``
    }

    case 'horizontalRule':
      return '---'

    case 'image':
      return `![${node.attrs?.alt || ''}](${node.attrs?.src || ''})`

    case 'table':
      return serializeTable(node)

    case 'callout': {
      const calloutType = node.attrs?.type || 'info'
      const content = (node.content || []).map((child) => serializeNode(child, depth)).join('\n')
      return `> [!${calloutType}]\n${content.split('\n').map((line) => `> ${line}`).join('\n')}`
    }

    case 'docLink':
      return `[[${node.attrs?.title || ''}]]`

    case 'codeEmbed': {
      const { filePath, startLine, endLine, language, content: code } = node.attrs || {}
      const header = `<!-- code-embed: ${filePath}:${startLine}-${endLine} -->`
      return `${header}\n\`\`\`${language || ''}\n${code || ''}\n\`\`\``
    }

    case 'extractionBlock':
      return `<!-- extraction: ${node.attrs?.extractionId} (${node.attrs?.extractionType}) -->\n${node.attrs?.summary || ''}`

    default:
      if (node.content) {
        return node.content.map((child) => serializeNode(child, depth)).join('\n\n')
      }
      return node.text || ''
  }
}

function serializeListItem(item: JSONContent, depth: number, prefix: string): string {
  const indent = '  '.repeat(depth)
  const content = (item.content || [])
    .map((child, i) => {
      const text = serializeNode(child, depth + 1)
      return i === 0 ? `${indent}${prefix}${text}` : `${indent}  ${text}`
    })
    .join('\n')
  return content
}

function serializeInline(content?: JSONContent[]): string {
  if (!content) return ''
  return content.map(serializeInlineNode).join('')
}

function serializeInlineNode(node: JSONContent): string {
  if (node.type === 'docLink') {
    return `[[${node.attrs?.title || ''}]]`
  }

  let text = node.text || ''
  if (!node.marks) return text

  for (const mark of node.marks) {
    switch (mark.type) {
      case 'bold':
        text = `**${text}**`
        break
      case 'italic':
        text = `*${text}*`
        break
      case 'strike':
        text = `~~${text}~~`
        break
      case 'code':
        text = `\`${text}\``
        break
      case 'link':
        text = `[${text}](${mark.attrs?.href || ''})`
        break
      case 'underline':
        text = `<u>${text}</u>`
        break
      case 'highlight':
        text = `==${text}==`
        break
    }
  }

  return text
}

function serializeTable(node: JSONContent): string {
  const rows = node.content || []
  if (rows.length === 0) return ''

  const lines: string[] = []

  rows.forEach((row, rowIndex) => {
    const cells = (row.content || []).map((cell) => {
      const content = (cell.content || [])
        .map((child) => serializeInline(child.content))
        .join(' ')
      return content || ' '
    })
    lines.push(`| ${cells.join(' | ')} |`)

    // Add separator after first row (header)
    if (rowIndex === 0) {
      lines.push(`| ${cells.map(() => '---').join(' | ')} |`)
    }
  })

  return lines.join('\n')
}
