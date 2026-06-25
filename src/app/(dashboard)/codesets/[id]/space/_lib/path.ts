export type PathMode = 'file' | 'directory'

const SEPARATOR = '/'

export function splitPath(value: string): string[] {
    return value.split(SEPARATOR).filter(Boolean)
}

export function joinPath(parts: string[]): string {
    return parts
        .map((part) => part.trim())
        .filter(Boolean)
        .join(SEPARATOR)
}

export function getBaseName(value: string): string {
    if (!value) return ''
    const parts = splitPath(value)
    return parts.length === 0 ? value : parts[parts.length - 1]
}

export function getParentPath(value: string): string {
    const parts = splitPath(value)
    if (parts.length <= 1) return ''
    return joinPath(parts.slice(0, -1))
}

export function joinPathWithName(parent: string, name: string): string {
    const next = getSafeFileName(name)
    if (!parent) return next
    return `${parent}/${next}`
}

export function getSafeFileName(value: string): string {
    return value.trim()
}

export function isRootPath(value: string): boolean {
    return value.length === 0
}

export function pathDescendsFrom(candidate: string, ancestor: string): boolean {
    if (!ancestor || !candidate) return false
    if (candidate === ancestor) return true
    return candidate.startsWith(`${ancestor}${SEPARATOR}`)
}

export function isMoveValid(fromPath: string, toParentPath: string): boolean {
    if (!fromPath || !toParentPath) return true
    if (fromPath === toParentPath) return false
    if (pathDescendsFrom(toParentPath, fromPath)) return false
    return true
}
