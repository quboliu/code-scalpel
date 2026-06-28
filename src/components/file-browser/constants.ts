export const NODE_STYLES: Record<string, { color: string; label: string }> = {
    Package:   { color: '#7c3aed', label: 'Package' },
    File:      { color: '#64748b', label: 'File' },
    Class:     { color: '#2563eb', label: 'Class' },
    Struct:    { color: '#0891b2', label: 'Struct' },
    Interface: { color: '#8b5cf6', label: 'Interface' },
    Function:  { color: '#22c55e', label: 'Function' },
    Method:    { color: '#16a34a', label: 'Method' },
    Variable:  { color: '#d97706', label: 'Variable' },
    Constant:  { color: '#ea580c', label: 'Constant' },
    TypeAlias: { color: '#6366f1', label: 'TypeAlias' },
    Field:     { color: '#f59e0b', label: 'Field' },
}
export const DEFAULT_NODE_STYLE = { color: '#94a3b8', label: 'Entity' }

export const EDGE_STYLES: Record<string, { color: string; dash?: number[] }> = {
    CALLS:      { color: '#94a3b8' },
    CONTAINS:   { color: '#7c3aed', dash: [6, 3] },
    DEFINES:    { color: '#0891b2', dash: [4, 4] },
    IMPORTS:    { color: '#f59e0b', dash: [8, 4] },
    IMPLEMENTS: { color: '#22c55e', dash: [3, 3] },
    EMBEDS:     { color: '#ea580c', dash: [5, 5] },
    REFERENCES: { color: '#6366f1', dash: [2, 2] },
}

export const MAX_DEFAULT_EXTERNAL = 20

/** Map file extension to CodeMirror language ID */
export function extToLanguage(ext: string): string {
    const map: Record<string, string> = {
        '.go': 'go',
        '.ts': 'typescript',
        '.tsx': 'typescript',
        '.js': 'javascript',
        '.jsx': 'javascript',
        '.py': 'python',
        '.java': 'java',
        '.rs': 'rust',
        '.c': 'c',
        '.cpp': 'cpp',
        '.h': 'c',
        '.hpp': 'cpp',
        '.cs': 'csharp',
        '.rb': 'ruby',
        '.php': 'php',
        '.swift': 'swift',
        '.kt': 'kotlin',
        '.scala': 'scala',
        '.r': 'r',
        '.R': 'r',
        '.sql': 'sql',
        '.sh': 'shell',
        '.bash': 'shell',
        '.zsh': 'shell',
        '.ps1': 'powershell',
        '.md': 'markdown',
        '.json': 'json',
        '.yaml': 'yaml',
        '.yml': 'yaml',
        '.toml': 'ini',
        '.xml': 'xml',
        '.html': 'html',
        '.htm': 'html',
        '.css': 'css',
        '.scss': 'scss',
        '.less': 'less',
        '.graphql': 'graphql',
        '.gql': 'graphql',
        '.proto': 'protobuf',
        '.dockerfile': 'dockerfile',
        '.lua': 'lua',
        '.perl': 'perl',
        '.pl': 'perl',
        '.dart': 'dart',
        '.vue': 'html',
        '.svelte': 'html',
        '.tf': 'hcl',
        '.env': 'ini',
        '.ini': 'ini',
        '.cfg': 'ini',
        '.conf': 'ini',
        '.bat': 'bat',
        '.cmake': 'cmake',
    }
    return map[ext.toLowerCase()] || 'plaintext'
}

/** Map file name (basename) to CodeMirror language ID for special files */
export function filenameToLanguage(name: string): string | null {
    const lower = name.toLowerCase()
    const map: Record<string, string> = {
        'dockerfile': 'dockerfile',
        'makefile': 'makefile',
        'cmakelists.txt': 'cmake',
        'jenkinsfile': 'groovy',
        'vagrantfile': 'ruby',
        'gemfile': 'ruby',
        'rakefile': 'ruby',
        '.gitignore': 'ignore',
        '.dockerignore': 'ignore',
        '.editorconfig': 'ini',
        '.env': 'ini',
        '.env.local': 'ini',
        '.env.production': 'ini',
    }
    return map[lower] || null
}

export type ThemeVars = Record<string, string>

export const FILE_BROWSER_THEME_VARS: ThemeVars = {
    '--fb-bg':            '#ffffff',
    '--fb-bg-secondary':  '#f9fafb',
    '--fb-bg-tertiary':   '#f3f4f6',
    '--fb-bg-input':      '#ffffff',
    '--fb-bg-hover':      '#f9fafb',
    '--fb-bg-warning':    '#fffbeb',
    '--fb-bg-selection':  '#dbeafe',
    '--fb-bg-ctx-hover':  '#eff6ff',
    '--fb-border':        '#f3f4f6',
    '--fb-border-focus':  '#93c5fd',
    '--fb-text':          '#1f2937',
    '--fb-text-heading':  '#111827',
    '--fb-text-muted':    '#6b7280',
    '--fb-text-active':   '#111827',
    '--fb-text-inactive': '#6b7280',
    '--fb-text-divider':  '#e5e7eb',
    '--fb-text-warning':  '#b45309',
    '--fb-indicator':     '#2563eb',
    '--fb-drop-indicator':'#2563eb',
    '--fb-scrollbar':     'rgba(0,0,0,0.1)',
}
