export function fallbackLanguage(filePath: string): string {
    const ext = filePath.split('.').pop()?.toLowerCase()
    if (!ext || ext === filePath) return 'text'
    return ext
}

export function normalizeSourcePath(path: string): string {
    const normalized = path.replace(/\\/g, '/')
    const sourceIndex = normalized.lastIndexOf('/source/')
    if (sourceIndex >= 0) return normalized.slice(sourceIndex + '/source/'.length)
    return normalized.replace(/^\/+/, '')
}

export function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
