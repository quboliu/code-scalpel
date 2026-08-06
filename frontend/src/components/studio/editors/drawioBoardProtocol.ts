export const MERGE_SYNC_EXPORT_EVENT = 'merge-sync-export'

export type DrawioLoadAction = 'load' | 'merge'

// draw.io's `merge` action diffs pages by <diagram id="..."> identity, not by position —
// if the incoming xml's page id doesn't match what's currently open, merge *adds* a new
// page instead of replacing the current one, and the view stays on the old (now stale)
// page. That silently leaves the canvas showing empty/outdated content. So merge is only
// safe when the page-id sequence is unchanged (a true in-place edit of the same document);
// anything else — including the very first real content replacing the blank placeholder —
// must go through `load`.
export function drawioPageIds(xml: string | null | undefined): string[] {
  if (!xml) return []
  const ids: string[] = []
  const re = /<diagram\b[^>]*\bid="([^"]*)"/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml))) ids.push(m[1])
  return ids
}

export function sameDrawioDocumentIdentity(currentXml: string | null | undefined, nextXml: string | null | undefined): boolean {
  const currentIds = drawioPageIds(currentXml)
  const nextIds = drawioPageIds(nextXml)
  if (currentIds.length === 0 || nextIds.length === 0) return false
  if (currentIds.length !== nextIds.length) return false
  return currentIds.every((id, i) => id === nextIds[i])
}

export function nextDrawioLoadAction(currentXml: string | null | undefined, nextXml: string, forceLoad = false): DrawioLoadAction {
  if (forceLoad) return 'load'
  return sameDrawioDocumentIdentity(currentXml, nextXml) ? 'merge' : 'load'
}

export function drawioLoadPayload(xml: string, action: DrawioLoadAction): Record<string, unknown> {
  if (action === 'load') return { action: 'load', xml, autosave: 1, exportProtocol: true }
  return { action: 'merge', xml }
}

export function isMergeSyncExportParentEvent(parentEvent: string | undefined): boolean {
  return !!parentEvent?.startsWith(MERGE_SYNC_EXPORT_EVENT)
}
