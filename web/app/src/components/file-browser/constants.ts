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

/** Map file extension to Monaco language ID */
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

/** Map file name (basename) to Monaco language ID for special files */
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

/* ─── Theme CSS variable maps ───────────────────────────────── */

export type ThemeVars = Record<string, string>

export const darkThemeVars: ThemeVars = {
    '--fb-bg':            '#10100f',
    '--fb-bg-secondary':  '#171614',
    '--fb-bg-tertiary':   '#1e1c19',
    '--fb-bg-activitybar':'#1b1916',
    '--fb-bg-input':      '#222019',
    '--fb-bg-hover':      '#25221d',
    '--fb-bg-status':     '#171614',
    '--fb-bg-warning':    '#352a05',
    '--fb-bg-selection':  '#4a3823',
    '--fb-bg-ctx-hover':  '#2f291f',
    '--fb-border':        '#2c2924',
    '--fb-border-focus':  '#d4a574',
    '--fb-text':          '#d8d0c2',
    '--fb-text-heading':  '#ece2d4',
    '--fb-text-muted':    '#8b8174',
    '--fb-text-active':   '#f7f0e7',
    '--fb-text-inactive': '#aaa194',
    '--fb-text-divider':  '#4b453d',
    '--fb-text-warning':  '#e0b856',
    '--fb-text-status':   '#c6bba8',
    '--fb-indicator':     '#d4a574',
    '--fb-drop-indicator':'#d4a574',
    '--fb-scrollbar':     'rgba(212,165,116,0.18)',
}

export const lightThemeVars: ThemeVars = {
    '--fb-bg':            '#fbfaf7',
    '--fb-bg-secondary':  '#f1eee8',
    '--fb-bg-tertiary':   '#e9e4dc',
    '--fb-bg-activitybar':'#ebe7df',
    '--fb-bg-input':      '#fffdfa',
    '--fb-bg-hover':      '#eee9e0',
    '--fb-bg-status':     '#ebe6dc',
    '--fb-bg-warning':    '#fff8e1',
    '--fb-bg-selection':  '#e3d1b4',
    '--fb-bg-ctx-hover':  '#e7dcc9',
    '--fb-border':        '#d8d2c8',
    '--fb-border-focus':  '#b8874d',
    '--fb-text':          '#30302d',
    '--fb-text-heading':  '#262420',
    '--fb-text-muted':    '#7b756c',
    '--fb-text-active':   '#181817',
    '--fb-text-inactive': '#625f59',
    '--fb-text-divider':  '#c7c0b4',
    '--fb-text-warning':  '#795e00',
    '--fb-text-status':   '#4a4238',
    '--fb-indicator':     '#b8874d',
    '--fb-drop-indicator':'#b8874d',
    '--fb-scrollbar':     'rgba(74,66,56,0.18)',
}

export function getThemeVars(theme: 'dark' | 'light'): ThemeVars {
    return theme === 'dark' ? darkThemeVars : lightThemeVars
}
