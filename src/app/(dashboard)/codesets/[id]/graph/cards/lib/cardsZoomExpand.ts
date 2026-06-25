export const CARDS_ZOOM_EXPAND_THRESHOLD = 1

export function shouldAutoExpandFilesOnZoom({
    hasActivePackage,
    previousZoom,
    nextZoom,
    totalFiles,
    expandedFiles,
    threshold = CARDS_ZOOM_EXPAND_THRESHOLD,
}: {
    hasActivePackage: boolean
    previousZoom: number | null
    nextZoom: number
    totalFiles: number
    expandedFiles: number
    threshold?: number
}): boolean {
    if (!hasActivePackage) return false
    if (totalFiles <= 0 || expandedFiles >= totalFiles) return false
    if (nextZoom <= threshold) return false
    if (previousZoom === null || nextZoom <= previousZoom) return false
    return true
}
