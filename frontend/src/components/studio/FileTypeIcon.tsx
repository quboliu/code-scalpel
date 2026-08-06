/* Per-file-type icon for the asset tree. Follows code-scalpel's FileIcon pattern
   (a lucide line icon tinted with the type's brand colour) rather than embedding brand
   logos — refined, consistent, and MIT-licensed. Each of the 8 Studio file types gets a
   distinct, semantically-fitting glyph. */

import {
  FileText,
  Workflow,
  Network,
  Waypoints,
  Component,
  ListTree,
  PenTool,
  Shapes,
  type LucideIcon,
} from 'lucide-react'

import { type FileType, ENGINE_COLOR } from '@/lib/studio/store'

const TYPE_ICON: Record<FileType, LucideIcon> = {
  markdown: FileText, // document
  mermaid: Workflow, // flowchart
  drawio: Shapes, // boxes & shapes diagram
  excalidraw: PenTool, // hand-drawn whiteboard
  d2: Network, // declarative node graph
  graphviz: Waypoints, // connected node/edge graph
  plantuml: Component, // UML component/class
  markmap: ListTree, // mind map / tree
}

export function FileTypeIcon({ type, size = 14, className }: { type: FileType; size?: number; className?: string }) {
  const Icon = TYPE_ICON[type] ?? FileText
  return <Icon size={size} strokeWidth={1.9} className={className} style={{ color: ENGINE_COLOR[type] }} />
}

export default FileTypeIcon
