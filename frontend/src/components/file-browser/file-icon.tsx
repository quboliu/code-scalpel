import React from 'react'
import {
    FileCode2, FileText, FileJson, FileType, File,
    Folder, FolderOpen, Terminal, Database, Settings, Image,
    Lock, Package, FileSpreadsheet, Braces,
} from 'lucide-react'

interface FileIconProps {
    name: string
    isDir?: boolean
    isOpen?: boolean
    className?: string
}

const EXT_ICONS: Record<string, { icon: React.ElementType; color: string }> = {
    // Go
    '.go':    { icon: FileCode2, color: '#00ADD8' },
    // TypeScript
    '.ts':    { icon: FileCode2, color: '#3178C6' },
    '.tsx':   { icon: FileCode2, color: '#3178C6' },
    // JavaScript
    '.js':    { icon: FileCode2, color: '#F7DF1E' },
    '.jsx':   { icon: FileCode2, color: '#F7DF1E' },
    '.mjs':   { icon: FileCode2, color: '#F7DF1E' },
    '.cjs':   { icon: FileCode2, color: '#F7DF1E' },
    // Python
    '.py':    { icon: FileCode2, color: '#3776AB' },
    // Java
    '.java':  { icon: FileCode2, color: '#ED8B00' },
    // Rust
    '.rs':    { icon: FileCode2, color: '#CE422B' },
    // C/C++
    '.c':     { icon: FileCode2, color: '#A8B9CC' },
    '.cpp':   { icon: FileCode2, color: '#00599C' },
    '.h':     { icon: FileCode2, color: '#A8B9CC' },
    '.hpp':   { icon: FileCode2, color: '#00599C' },
    // C#
    '.cs':    { icon: FileCode2, color: '#68217A' },
    // Ruby
    '.rb':    { icon: FileCode2, color: '#CC342D' },
    // PHP
    '.php':   { icon: FileCode2, color: '#777BB4' },
    // Swift
    '.swift': { icon: FileCode2, color: '#FA7343' },
    // Kotlin
    '.kt':    { icon: FileCode2, color: '#7F52FF' },
    // Shell
    '.sh':    { icon: Terminal, color: '#4EAA25' },
    '.bash':  { icon: Terminal, color: '#4EAA25' },
    '.zsh':   { icon: Terminal, color: '#4EAA25' },
    // Data
    '.json':  { icon: Braces, color: '#F7DF1E' },
    '.yaml':  { icon: FileSpreadsheet, color: '#CB171E' },
    '.yml':   { icon: FileSpreadsheet, color: '#CB171E' },
    '.toml':  { icon: FileSpreadsheet, color: '#9C4121' },
    '.xml':   { icon: FileCode2, color: '#E34F26' },
    // Web
    '.html':  { icon: FileCode2, color: '#E34F26' },
    '.htm':   { icon: FileCode2, color: '#E34F26' },
    '.css':   { icon: FileCode2, color: '#1572B6' },
    '.scss':  { icon: FileCode2, color: '#CC6699' },
    '.less':  { icon: FileCode2, color: '#1D365D' },
    '.vue':   { icon: FileCode2, color: '#4FC08D' },
    '.svelte':{ icon: FileCode2, color: '#FF3E00' },
    // Docs
    '.md':    { icon: FileText, color: '#083FA1' },
    '.mdx':   { icon: FileText, color: '#083FA1' },
    '.txt':   { icon: FileText, color: '#6B7280' },
    '.rst':   { icon: FileText, color: '#6B7280' },
    // Config
    '.env':   { icon: Lock, color: '#ECD53F' },
    '.ini':   { icon: Settings, color: '#6B7280' },
    '.cfg':   { icon: Settings, color: '#6B7280' },
    '.conf':  { icon: Settings, color: '#6B7280' },
    // Database
    '.sql':   { icon: Database, color: '#336791' },
    // Proto
    '.proto': { icon: FileCode2, color: '#6B7280' },
    // Images
    '.png':   { icon: Image, color: '#4FC08D' },
    '.jpg':   { icon: Image, color: '#4FC08D' },
    '.jpeg':  { icon: Image, color: '#4FC08D' },
    '.svg':   { icon: Image, color: '#FFB13B' },
    '.gif':   { icon: Image, color: '#4FC08D' },
    '.ico':   { icon: Image, color: '#4FC08D' },
    // Archives
    '.zip':   { icon: Package, color: '#6B7280' },
    '.tar':   { icon: Package, color: '#6B7280' },
    '.gz':    { icon: Package, color: '#6B7280' },
}

const SPECIAL_FILES: Record<string, { icon: React.ElementType; color: string }> = {
    'dockerfile':     { icon: FileCode2, color: '#2496ED' },
    'makefile':       { icon: Terminal, color: '#6D8086' },
    'cmakelists.txt': { icon: FileCode2, color: '#064F8C' },
    '.gitignore':     { icon: Settings, color: '#F05032' },
    '.dockerignore':  { icon: Settings, color: '#2496ED' },
    '.editorconfig':  { icon: Settings, color: '#6B7280' },
    'license':        { icon: FileType, color: '#D4AA00' },
    'readme.md':      { icon: FileText, color: '#083FA1' },
    'package.json':   { icon: Braces, color: '#CB3837' },
    'tsconfig.json':  { icon: Braces, color: '#3178C6' },
    'go.mod':         { icon: FileText, color: '#00ADD8' },
    'go.sum':         { icon: FileText, color: '#00ADD8' },
    'cargo.toml':     { icon: Package, color: '#CE422B' },
}

function getFileIcon(name: string): { icon: React.ElementType; color: string } {
    // Check special filenames first
    const lower = name.toLowerCase()
    const special = SPECIAL_FILES[lower]
    if (special) return special

    // Check extension
    const dotIndex = name.lastIndexOf('.')
    if (dotIndex !== -1) {
        const ext = name.slice(dotIndex).toLowerCase()
        const match = EXT_ICONS[ext]
        if (match) return match
    }

    return { icon: File, color: '#6B7280' }
}

export const FileIcon = React.memo(function FileIcon({ name, isDir, isOpen, className = 'h-4 w-4' }: FileIconProps) {
    if (isDir) {
        const Icon = isOpen ? FolderOpen : Folder
        return <Icon className={className} style={{ color: '#E8A317' }} />
    }

    const { icon: Icon, color } = getFileIcon(name)
    return <Icon className={className} style={{ color }} />
})
