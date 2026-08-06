/**
 * 语言官方 logo（public/lang-icons/*.svg）→ IconMeta 映射。
 * 原埋在 codesets/page.tsx 内部；task 202607050629 追加轮抽到共享 lib，
 * 供 codesets 筛选栏与 Studio 空间切换器等全站复用。
 * invertDark：深色主题需要反色的单色 logo（rust）。
 */
export type IconMeta = { src: string; invertDark: boolean }

const LANG_ICON: Record<string, string> = {
    polyglot: 'polyglot',
    go: 'go',
    python: 'python',
    c: 'c',
    cpp: 'cpp',
    'c++': 'cpp',
    java: 'java',
    rust: 'rust',
    typescript: 'typescript',
    javascript: 'javascript',
    php: 'php',
}

export function langIcon(language: string | undefined): IconMeta | null {
    const slug = LANG_ICON[(language || '').toLowerCase()]
    return slug ? { src: `/lang-icons/${slug}.svg`, invertDark: slug === 'rust' } : null
}
