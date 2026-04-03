// Centralized design tokens for Code Scalpel.
// All color constants, gradients, and style mappings should be defined here.

// ─── Code Entity Colors (shared by graph and file-browser) ─────────

export const NODE_TYPE_COLORS: Record<string, string> = {
    Package:    '#7c3aed',
    File:       '#64748b',
    Class:      '#2563eb',
    Struct:     '#0891b2',
    Interface:  '#8b5cf6',
    Function:   '#059669',
    Method:     '#16a34a',
    Variable:   '#d97706',
    Constant:   '#ea580c',
    Enum:       '#dc2626',
    TypeAlias:  '#6366f1',
    Field:      '#f59e0b',
    Parameter:  '#78716c',
    BasicBlock: '#e11d48',
}
export const DEFAULT_NODE_COLOR = '#94a3b8'

// ─── Edge Colors ────────────────────────────────────────────────────

export const EDGE_TYPE_COLORS: Record<string, string> = {
    CALLS:      '#94a3b8',
    CONTAINS:   '#7c3aed',
    DEFINES:    '#0891b2',
    READS:      '#0ea5e9',
    WRITES:     '#f97316',
    IMPORTS:    '#f59e0b',
    IMPLEMENTS: '#22c55e',
    EMBEDS:     '#ea580c',
    REFERENCES: '#6366f1',
    CFG_NEXT:   '#64748b',
    CFG_TRUE:   '#16a34a',
    CFG_FALSE:  '#dc2626',
}

// ─── Tool / Category Badge Colors ───────────────────────────────────

export const CATEGORY_BADGE_STYLES: Record<string, string> = {
    graph:      'bg-blue-100 text-blue-700',
    file:       'bg-green-100 text-green-700',
    meta:       'bg-amber-100 text-amber-700',
    generation: 'bg-purple-100 text-purple-700',
}

// ─── Memory Type Colors ─────────────────────────────────────────────

export const MEMORY_TYPE_STYLES: Record<string, string> = {
    project_insight:  'bg-blue-100 text-blue-700',
    analysis_pattern: 'bg-green-100 text-green-700',
    entity_note:      'bg-orange-100 text-orange-700',
}

// ─── Project Card Gradients ─────────────────────────────────────────

export const CARD_GRADIENTS = [
    'from-purple-500 via-pink-500 to-red-400',
    'from-blue-500 via-cyan-400 to-teal-400',
    'from-amber-400 via-orange-500 to-red-500',
    'from-green-400 via-emerald-500 to-teal-500',
    'from-indigo-500 via-purple-500 to-pink-400',
    'from-rose-400 via-fuchsia-500 to-purple-500',
    'from-sky-400 via-blue-500 to-indigo-500',
    'from-yellow-400 via-amber-500 to-orange-500',
    'from-teal-400 via-cyan-500 to-blue-500',
    'from-pink-400 via-rose-400 to-orange-300',
]

// ─── Agent Strategy Card Styles ─────────────────────────────────────

export const STRATEGY_CARD_STYLES: Record<string, { gradient: string; iconColor: string }> = {
    architecture_review: { gradient: 'from-blue-500/10 to-cyan-500/10',     iconColor: 'text-blue-600' },
    change_impact:       { gradient: 'from-amber-500/10 to-orange-500/10',  iconColor: 'text-amber-600' },
    onboarding:          { gradient: 'from-green-500/10 to-emerald-500/10', iconColor: 'text-green-600' },
    security_scan:       { gradient: 'from-red-500/10 to-pink-500/10',      iconColor: 'text-red-600' },
    performance_audit:   { gradient: 'from-purple-500/10 to-violet-500/10', iconColor: 'text-purple-600' },
}
export const DEFAULT_STRATEGY_STYLE = { gradient: 'from-slate-500/10 to-gray-500/10', iconColor: 'text-slate-600' }
