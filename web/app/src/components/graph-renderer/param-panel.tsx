'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { GraphEngine } from './index'
import { ENGINE_PARAM_SCHEMAS, type ParamDef, type ParamGroup } from './param-schemas'

interface ParamPanelProps {
    engine: GraphEngine
    values: Record<string, Record<string, any>>
    onChange: (groupId: string, key: string, value: any) => void
}

export function ParamPanel({ engine, values, onChange }: ParamPanelProps) {
    const groups = ENGINE_PARAM_SCHEMAS[engine] || []
    const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
        const init: Record<string, boolean> = {}
        groups.forEach((g, i) => { init[g.id] = i < 2 }) // first 2 expanded
        return init
    })

    if (groups.length === 0) return null

    return (
        <div className="space-y-1.5">
            {groups.map((group) => (
                <ParamGroupPanel
                    key={group.id}
                    group={group}
                    values={values[group.id] || {}}
                    isExpanded={expanded[group.id] ?? false}
                    onToggle={() => setExpanded((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}
                    onChange={(key, value) => onChange(group.id, key, value)}
                />
            ))}
        </div>
    )
}

function ParamGroupPanel({
    group,
    values,
    isExpanded,
    onToggle,
    onChange,
}: {
    group: ParamGroup
    values: Record<string, any>
    isExpanded: boolean
    onToggle: () => void
    onChange: (key: string, value: any) => void
}) {
    return (
        <div className="rounded-lg border border-border/50 bg-card overflow-hidden">
            <button
                onClick={onToggle}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-muted/30 transition-colors"
            >
                {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                )}
                <span className="text-sm">{group.icon}</span>
                <span className="text-[13px] font-semibold text-foreground">{group.label}</span>
                <span className="ml-auto text-[11px] text-muted-foreground/60">
                    {group.params.length} 项
                </span>
            </button>

            {isExpanded && (
                <div className="border-t border-border/30 px-3 py-3">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {group.params.map((param) => (
                            <ParamInput
                                key={param.key}
                                param={param}
                                value={values[param.key] ?? param.default}
                                onChange={(val) => onChange(param.key, val)}
                            />
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}

function ParamInput({
    param,
    value,
    onChange,
}: {
    param: ParamDef
    value: any
    onChange: (value: any) => void
}) {
    const baseInput = 'h-8 w-full rounded-md border border-input bg-background px-2.5 text-[12px] text-foreground outline-none focus:ring-1 focus:ring-ring/40 transition-colors'

    return (
        <div className="space-y-1">
            <label className="block text-[11px] font-medium text-muted-foreground">
                {param.label}
            </label>

            {param.type === 'select' && (
                <select
                    className={baseInput}
                    value={String(value)}
                    onChange={(e) => onChange(e.target.value)}
                >
                    {param.options?.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                    ))}
                </select>
            )}

            {param.type === 'color' && (
                <div className="flex items-center gap-1.5">
                    <input
                        type="color"
                        className="h-8 w-8 cursor-pointer rounded border border-input p-0.5"
                        value={String(value)}
                        onChange={(e) => onChange(e.target.value)}
                    />
                    <input
                        type="text"
                        className={`${baseInput} flex-1 font-mono`}
                        value={String(value)}
                        onChange={(e) => onChange(e.target.value)}
                    />
                </div>
            )}

            {param.type === 'number' && (
                <div className="flex items-center gap-1.5">
                    <input
                        type="range"
                        className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-muted accent-primary"
                        min={param.min}
                        max={param.max}
                        step={param.step}
                        value={Number(value)}
                        onChange={(e) => onChange(Number(e.target.value))}
                    />
                    <span className="w-10 text-right font-mono text-[11px] text-muted-foreground">
                        {value}
                    </span>
                </div>
            )}

            {param.type === 'text' && (
                <input
                    type="text"
                    className={baseInput}
                    value={String(value)}
                    onChange={(e) => onChange(e.target.value)}
                />
            )}

            {param.type === 'boolean' && (
                <button
                    type="button"
                    onClick={() => onChange(!value)}
                    className={`h-8 w-full rounded-md border text-[12px] font-medium transition-colors ${
                        value
                            ? 'border-primary/30 bg-primary/10 text-primary'
                            : 'border-input bg-background text-muted-foreground'
                    }`}
                >
                    {value ? 'ON' : 'OFF'}
                </button>
            )}
        </div>
    )
}

/**
 * Serialize parameter values into source code preamble for each engine.
 */
export function serializeParams(engine: GraphEngine, params: Record<string, Record<string, any>>): string {
    switch (engine) {
        case 'graphviz':
            return serializeGraphvizParams(params)
        case 'mermaid':
            return serializeMermaidParams(params)
        case 'd2':
            return serializeD2Params(params)
        case 'plantuml':
            return serializePlantUMLParams(params)
        default:
            return ''
    }
}

function serializeGraphvizParams(params: Record<string, Record<string, any>>): string {
    const lines: string[] = []
    const graph = params['graph'] || {}
    const node = params['node'] || {}
    const edge = params['edge'] || {}

    const graphAttrs = Object.entries(graph).filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => `${k}=${typeof v === 'string' && !v.match(/^[\d.]+$/) ? `"${v}"` : v}`)
    if (graphAttrs.length) lines.push(`    graph [${graphAttrs.join(', ')}];`)

    const nodeAttrs = Object.entries(node).filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => `${k}=${typeof v === 'string' && !v.match(/^[\d.]+$/) ? `"${v}"` : v}`)
    if (nodeAttrs.length) lines.push(`    node [${nodeAttrs.join(', ')}];`)

    const edgeAttrs = Object.entries(edge).filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => `${k}=${typeof v === 'string' && !v.match(/^[\d.]+$/) ? `"${v}"` : v}`)
    if (edgeAttrs.length) lines.push(`    edge [${edgeAttrs.join(', ')}];`)

    return lines.length ? lines.join('\n') + '\n' : ''
}

function serializeMermaidParams(params: Record<string, Record<string, any>>): string {
    const theme = params['theme'] || {}
    const themeVars = params['themeVariables'] || {}
    const flowchart = params['flowchart'] || {}

    const config: any = {}
    if (theme['theme']) config.theme = theme['theme']
    if (Object.keys(themeVars).length) config.themeVariables = themeVars
    if (Object.keys(flowchart).length) config.flowchart = flowchart
    if (theme['fontFamily']) {
        config.themeVariables = { ...config.themeVariables, fontFamily: theme['fontFamily'] }
    }

    if (Object.keys(config).length === 0) return ''
    return `%%{init: ${JSON.stringify(config)}}%%\n`
}

function serializeD2Params(params: Record<string, Record<string, any>>): string {
    const layout = params['layout'] || {}
    const style = params['style'] || {}
    const lines: string[] = []

    if (layout['direction']) lines.push(`direction: ${layout['direction']}`)
    for (const [k, v] of Object.entries(style)) {
        if (v !== undefined && v !== '') lines.push(`*.style.${k}: ${typeof v === 'string' ? `"${v}"` : v}`)
    }

    return lines.length ? lines.join('\n') + '\n\n' : ''
}

function serializePlantUMLParams(params: Record<string, Record<string, any>>): string {
    const lines: string[] = []
    for (const [, group] of Object.entries(params)) {
        for (const [k, v] of Object.entries(group)) {
            if (v === undefined || v === '') continue
            if (typeof v === 'boolean') {
                lines.push(`skinparam ${k} ${v ? 'true' : 'false'}`)
            } else {
                lines.push(`skinparam ${k} ${v}`)
            }
        }
    }
    return lines.length ? lines.join('\n') + '\n' : ''
}
