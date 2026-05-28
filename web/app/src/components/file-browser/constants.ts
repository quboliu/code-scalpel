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
    // 背景色阶锚定到整站深色背景 #0a0a0a（globals.css --background: 0 0% 4%），
    // 其余层在其上做微妙抬升以区分面板，避免文件浏览器整块比全站偏亮不协调。
    '--fb-bg':            '#0a0a0a',
    '--fb-bg-secondary':  '#141414',
    '--fb-bg-tertiary':   '#1a1a1a',
    '--fb-bg-activitybar':'#1f1f1f',
    '--fb-bg-input':      '#242424',
    '--fb-bg-hover':      '#1c1c1c',
    '--fb-bg-status':     '#007acc',
    '--fb-bg-warning':    '#352a05',
    '--fb-bg-selection':  '#04395e',
    '--fb-bg-ctx-hover':  '#094771',
    '--fb-border':        '#262626',
    '--fb-border-focus':  '#007fd4',
    '--fb-text':          '#cccccc',
    '--fb-text-heading':  '#bbbbbb',
    '--fb-text-muted':    '#858585',
    '--fb-text-active':   '#ffffff',
    '--fb-text-inactive': '#969696',
    '--fb-text-divider':  '#555555',
    '--fb-text-warning':  '#cca700',
    '--fb-text-status':   '#ffffff',
    '--fb-indicator':     '#007fd4',
    '--fb-drop-indicator':'#007fd4',
    '--fb-scrollbar':     'rgba(255,255,255,0.1)',
}

export const lightThemeVars: ThemeVars = {
    '--fb-bg':            '#ffffff',
    '--fb-bg-secondary':  '#f3f3f3',
    '--fb-bg-tertiary':   '#e8e8e8',
    '--fb-bg-activitybar':'#e0e0e0',
    '--fb-bg-input':      '#ffffff',
    '--fb-bg-hover':      '#e8e8e8',
    '--fb-bg-status':     '#007acc',
    '--fb-bg-warning':    '#fff8e1',
    '--fb-bg-selection':  '#add6ff',
    '--fb-bg-ctx-hover':  '#0060c0',
    '--fb-border':        '#cecece',
    '--fb-border-focus':  '#007fd4',
    '--fb-text':          '#333333',
    '--fb-text-heading':  '#444444',
    '--fb-text-muted':    '#717171',
    '--fb-text-active':   '#333333',
    '--fb-text-inactive': '#666666',
    '--fb-text-divider':  '#cccccc',
    '--fb-text-warning':  '#795e00',
    '--fb-text-status':   '#ffffff',
    '--fb-indicator':     '#007fd4',
    '--fb-drop-indicator':'#007fd4',
    '--fb-scrollbar':     'rgba(0,0,0,0.1)',
}

export function getThemeVars(theme: 'dark' | 'light'): ThemeVars {
    return theme === 'dark' ? darkThemeVars : lightThemeVars
}
