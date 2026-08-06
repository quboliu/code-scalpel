/**
 * Maps Lezer markdown node names to their handler. The core ViewPlugin walks
 * the syntax tree over the viewport and dispatches each node here. Names that
 * have no entry are ignored (so the extension degrades gracefully whatever
 * markdown sub‑extensions the host editor has enabled).
 */
import type { SyntaxNodeRef } from '@lezer/common'
import type { LPBuilder } from '../context'

import { heading, headerMark } from './headings'
import { strong, emphasis, strikethrough, delimiterMark } from './emphasis'
import { inlineCode, codeMark, fencedCode, indentedCode } from './code'
import { link, linkMark, url, image, autolink } from './links'
import { listMark } from './lists'
import { blockquote, quoteMark } from './blockquote'
import { horizontalRule } from './rule'

export type Handler = (node: SyntaxNodeRef, ctx: LPBuilder) => void

export const treeHandlers: Record<string, Handler> = {
  // headings
  ATXHeading1: heading,
  ATXHeading2: heading,
  ATXHeading3: heading,
  ATXHeading4: heading,
  ATXHeading5: heading,
  ATXHeading6: heading,
  SetextHeading1: heading,
  SetextHeading2: heading,
  HeaderMark: headerMark,

  // emphasis
  StrongEmphasis: strong,
  Emphasis: emphasis,
  Strikethrough: strikethrough,
  EmphasisMark: delimiterMark,
  StrikethroughMark: delimiterMark,
  StrikethroughDelim: delimiterMark,

  // code
  InlineCode: inlineCode,
  CodeMark: codeMark,
  FencedCode: fencedCode,
  CodeBlock: indentedCode,

  // links & images
  Link: link,
  LinkMark: linkMark,
  URL: url,
  Image: image,
  Autolink: autolink,

  // lists
  ListMark: listMark,

  // quotes & callouts
  Blockquote: blockquote,
  QuoteMark: quoteMark,

  // rules
  HorizontalRule: horizontalRule,
}

export { runInline } from './inlineRegex'
