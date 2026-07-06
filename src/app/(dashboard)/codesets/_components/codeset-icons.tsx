import type { ReactNode } from 'react'
import type { IconMeta } from '@/lib/lang-icon'
import { cn } from '@/lib/utils'

// langIcon/IconMeta 已抽到 @/lib/lang-icon（Studio 空间切换器等复用）。

const FW_DARK = new Set(['express', 'threejs', 'nextjs'])
const FW_ALIAS: Record<string, string> = {
    react: 'react',
    vue: 'vuejs',
    vuejs: 'vuejs',
    svelte: 'svelte',
    sveltejs: 'svelte',
    sveltekit: 'svelte',
    express: 'express',
    jest: 'jest',
    vite: 'vitejs',
    vitejs: 'vitejs',
    webpack: 'webpack',
    rollup: 'rollup',
    bun: 'bun',
    fastapi: 'fastapi',
    spring: 'spring',
    springboot: 'spring',
    django: 'django',
    flask: 'flask',
    numpy: 'numpy',
    pytest: 'pytest',
    laravel: 'laravel',
    symfony: 'symfony',
    qt: 'qt',
    redux: 'redux',
    next: 'nextjs',
    nextjs: 'nextjs',
    nestjs: 'nestjs',
    tailwind: 'tailwindcss',
    tailwindcss: 'tailwindcss',
    eslint: 'eslint',
    babel: 'babel',
    jquery: 'jquery',
    bootstrap: 'bootstrap',
    d3: 'd3js',
    d3js: 'd3js',
    three: 'threejs',
    threejs: 'threejs',
    electron: 'electron',
    graphql: 'graphql',
    axios: 'axios',
    mocha: 'mocha',
    storybook: 'storybook',
    vitest: 'vitest',
    cypress: 'cypressio',
    jasmine: 'jasmine',
}

export function frameworkIcon(name: string): IconMeta | null {
    let normalized = (name || '').toLowerCase().replace(/^@/, '')
    if (normalized.includes('rollup')) normalized = 'rollup'
    const slug = FW_ALIAS[normalized] || FW_ALIAS[normalized.replace(/[^a-z0-9]/g, '')]
    return slug ? { src: `/framework-icons/${slug}.svg`, invertDark: FW_DARK.has(slug) } : null
}

function IconImage({ icon }: { icon: IconMeta }) {
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={icon.src} alt="" className={cn('h-full w-full flex-none object-contain', icon.invertDark && 'dark:invert')} />
    )
}

export function iconForFilter(icon: IconMeta | null): ReactNode {
    return icon ? <IconImage icon={icon} /> : undefined
}
