/**
 * GitHub linguist 语言色 —— 给卡片/行的语言色点用真实社区配色（对标 GitHub repo 卡）。
 * 未命中回退中性灰。lowercase 归一，cpp/c++ 同档。
 *
 * task 202606050215（codesets 提质感）引入；202606051346 follow-up 抽到 lib 便于单测。
 */
export const LANG_FALLBACK_COLOR = '#94a3b8'

export const LANG_COLORS: Record<string, string> = {
    polyglot: '#64748b',
    typescript: '#3178c6',
    javascript: '#f1e05a',
    go: '#00ADD8',
    python: '#3572A5',
    rust: '#dea584',
    java: '#b07219',
    c: '#555555',
    'c++': '#f34b7d',
    cpp: '#f34b7d',
    'c#': '#178600',
    csharp: '#178600',
    ruby: '#701516',
    php: '#4F5D95',
    swift: '#F05138',
    kotlin: '#A97BFF',
    shell: '#89e051',
    bash: '#89e051',
    html: '#e34c26',
    css: '#563d7c',
    vue: '#41b883',
    scala: '#c22d40',
    dart: '#00B4AB',
}

export function langColor(lang: string | undefined): string {
    if (!lang) return LANG_FALLBACK_COLOR
    return LANG_COLORS[lang.toLowerCase()] || LANG_FALLBACK_COLOR
}
