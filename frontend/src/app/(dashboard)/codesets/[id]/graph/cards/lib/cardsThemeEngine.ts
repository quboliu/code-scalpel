import type {
    CardsAccentSwatch,
    CardsHeadingFont,
    CardsThemePreset,
    CardsThemePresetId,
} from './cardsThemeRegistry'

type CardsThemeVariables = Record<`--${string}`, string>

// Cards 状态壳（loading/empty/error）不持有自己的主题存储，唯一真源是全站
// cs_theme 偏好（light | dark，默认 light）：light 固定映射 light-minimal，
// dark 映射 dark-gold（Cards dashboard ready 后的 localStorage preset 选择不受影响）。
export function resolveCardsStatusShellPresetId(siteTheme: 'light' | 'dark'): CardsThemePresetId {
    return siteTheme === 'dark' ? 'dark-gold' : 'light-minimal'
}

const DARK_NODE_COLORS: Record<string, string> = {
    'node-file': '#4a7c9b',
    'node-function': '#5a9e6f',
    'node-class': '#8b6fb0',
    'node-module': '#c9a06c',
    'node-concept': '#b07a8a',
    'node-config': '#5eead4',
    'node-document': '#7dd3fc',
    'node-service': '#a78bfa',
    'node-table': '#6ee7b7',
    'node-endpoint': '#fdba74',
    'node-pipeline': '#fda4af',
    'node-schema': '#fcd34d',
    'node-resource': '#a5b4fc',
}

const LIGHT_NODE_COLORS: Record<string, string> = {
    'node-file': '#3a6a87',
    'node-function': '#488a5b',
    'node-class': '#755d99',
    'node-module': '#a88a56',
    'node-concept': '#966674',
    'node-config': '#14b8a6',
    'node-document': '#38bdf8',
    'node-service': '#8b5cf6',
    'node-table': '#34d399',
    'node-endpoint': '#fb923c',
    'node-pipeline': '#fb7185',
    'node-schema': '#facc15',
    'node-resource': '#818cf8',
}

const KNOWLEDGE_NODE_COLORS: Record<string, string> = {
    'node-article': '#d4a574',
    'node-entity': '#7ba4c9',
    'node-topic': '#c9b06c',
    'node-claim': '#6fb07a',
    'node-source': '#8a8a8a',
}

const DIFF_COLORS: Record<string, string> = {
    'diff-changed': '#e05252',
    'diff-affected': '#d4a030',
    'diff-changed-dim': 'rgba(224, 82, 82, 0.25)',
    'diff-affected-dim': 'rgba(212, 160, 48, 0.25)',
}

const FONT_VARIABLES: CardsThemeVariables = {
    '--font-serif': "'DM Serif Display', Georgia, serif",
    '--font-mono': "'JetBrains Mono', 'Fira Code', monospace",
    '--font-sans': 'Inter, system-ui, sans-serif',
}

export function buildCardsThemeVariables(
    preset: CardsThemePreset,
    accent: CardsAccentSwatch,
    headingFont: CardsHeadingFont,
): CardsThemeVariables {
    const isDark = preset.mode !== 'light'
    const base = {
        root: preset.colors.root,
        surface: preset.colors.surface,
        elevated: preset.colors.elevated,
        panel: preset.colors.panel,
        'text-primary': preset.colors.textPrimary,
        'text-secondary': preset.colors.textSecondary,
        'text-muted': preset.colors.textMuted,
        accent: accent.accent,
        'accent-dim': accent.accentDim,
        'accent-bright': accent.accentBright,
        'border-subtle': preset.colors.borderSubtle,
        'border-medium': preset.colors.borderMedium,
        ...(isDark ? DARK_NODE_COLORS : LIGHT_NODE_COLORS),
        ...KNOWLEDGE_NODE_COLORS,
        ...DIFF_COLORS,
    }

    const variables: CardsThemeVariables = {
        ...FONT_VARIABLES,
        ...prefixColorVariables(base),
        ...deriveFromAccent(accent.accent, isDark),
        '--font-heading': headingFontValue(headingFont),
        '--ua-root': preset.colors.root,
        '--ua-surface': preset.colors.surface,
        '--ua-elevated': preset.colors.elevated,
        '--ua-panel': preset.colors.panel,
        '--ua-accent': accent.accent,
        '--ua-accent-dim': accent.accentDim,
        '--ua-accent-bright': accent.accentBright,
        '--ua-text-primary': preset.colors.textPrimary,
        '--ua-text-secondary': preset.colors.textSecondary,
        '--ua-text-muted': preset.colors.textMuted,
        '--ua-border-subtle': preset.colors.borderSubtle,
        '--ua-border-medium': preset.colors.borderMedium,
        '--ua-heading-font': headingFontValue(headingFont),
        '--ua-font-sans': 'var(--font-sans)',
    }

    return variables
}

export function hexToRgb(hex: string): string {
    const h = hex.replace('#', '')
    const normalized = h.length === 3
        ? h.split('').map((char) => `${char}${char}`).join('')
        : h
    const n = parseInt(normalized, 16)
    if (!Number.isFinite(n)) return '0, 0, 0'
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`
}

function deriveFromAccent(accentHex: string, isDark: boolean): CardsThemeVariables {
    const rgb = hexToRgb(accentHex)
    return {
        '--color-border-subtle': `rgba(${rgb}, ${isDark ? 0.12 : 0.1})`,
        '--color-border-medium': `rgba(${rgb}, ${isDark ? 0.25 : 0.18})`,
        '--glass-bg': isDark ? 'rgba(20, 20, 20, 0.8)' : 'rgba(255, 255, 255, 0.8)',
        '--glass-bg-heavy': isDark ? 'rgba(20, 20, 20, 0.95)' : 'rgba(255, 255, 255, 0.95)',
        '--glass-border': `rgba(${rgb}, ${isDark ? 0.1 : 0.08})`,
        '--glass-border-heavy': `rgba(${rgb}, ${isDark ? 0.15 : 0.12})`,
        '--scrollbar-thumb': `rgba(${rgb}, 0.2)`,
        '--scrollbar-thumb-hover': `rgba(${rgb}, 0.35)`,
        '--glow-accent': `rgba(${rgb}, 0.15)`,
        '--glow-accent-strong': `rgba(${rgb}, 0.4)`,
        '--glow-accent-pulse': `rgba(${rgb}, 0.6)`,
        '--color-edge': `rgba(${rgb}, 0.3)`,
        '--color-edge-dim': `rgba(${rgb}, 0.08)`,
        '--color-edge-dot': `rgba(${rgb}, 0.15)`,
        '--color-accent-overlay-bg': `rgba(${rgb}, 0.05)`,
        '--color-accent-overlay-border': `rgba(${rgb}, 0.25)`,
        '--kbd-bg': `rgba(${rgb}, 0.1)`,
    }
}

function prefixColorVariables(values: Record<string, string>): CardsThemeVariables {
    const variables: CardsThemeVariables = {}
    for (const [key, value] of Object.entries(values)) {
        variables[`--color-${key}`] = value
    }
    return variables
}

function headingFontValue(font: CardsHeadingFont): string {
    if (font === 'sans') return 'var(--font-sans)'
    if (font === 'mono') return 'var(--font-mono)'
    return 'var(--font-serif)'
}
