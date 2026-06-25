/**
 * Engine parameter schemas — defines configurable attributes for each graph engine.
 * Parameters are organized in collapsible groups (graph/node/edge/cluster).
 */

export interface ParamDef {
    key: string
    label: string
    type: 'select' | 'color' | 'number' | 'text' | 'boolean'
    options?: string[]
    default: string | number | boolean
    min?: number
    max?: number
    step?: number
    description?: string
}

export interface ParamGroup {
    id: string
    label: string
    icon: string
    params: ParamDef[]
}

// ── Graphviz ──

export const GRAPHVIZ_PARAMS: ParamGroup[] = [
    {
        id: 'graph', label: '图级属性', icon: '📊',
        params: [
            { key: 'rankdir', label: '布局方向', type: 'select', options: ['TB', 'LR', 'BT', 'RL'], default: 'TB' },
            { key: 'bgcolor', label: '背景色', type: 'color', default: '#ffffff' },
            { key: 'splines', label: '连线样式', type: 'select', options: ['true', 'false', 'ortho', 'curved', 'polyline'], default: 'true' },
            { key: 'overlap', label: '重叠处理', type: 'select', options: ['true', 'false', 'scale', 'compress'], default: 'true' },
            { key: 'dpi', label: 'DPI', type: 'number', default: 96, min: 48, max: 300, step: 12 },
            { key: 'fontsize', label: '全局字号', type: 'number', default: 14, min: 8, max: 36, step: 1 },
            { key: 'nodesep', label: '节点间距', type: 'number', default: 0.25, min: 0.1, max: 2.0, step: 0.05 },
            { key: 'ranksep', label: '层级间距', type: 'number', default: 0.5, min: 0.1, max: 3.0, step: 0.1 },
        ],
    },
    {
        id: 'node', label: '节点属性', icon: '🔵',
        params: [
            { key: 'shape', label: '形状', type: 'select', options: ['box', 'ellipse', 'circle', 'diamond', 'plaintext', 'record', 'Mrecord', 'cylinder', 'note', 'tab', 'folder', 'component'], default: 'ellipse' },
            { key: 'style', label: '样式', type: 'select', options: ['solid', 'filled', 'dashed', 'dotted', 'bold', 'rounded', 'filled,rounded'], default: 'solid' },
            { key: 'fillcolor', label: '填充色', type: 'color', default: '#ffffff' },
            { key: 'color', label: '边框色', type: 'color', default: '#000000' },
            { key: 'fontsize', label: '字号', type: 'number', default: 14, min: 8, max: 36, step: 1 },
            { key: 'fontcolor', label: '字色', type: 'color', default: '#000000' },
            { key: 'penwidth', label: '边框宽度', type: 'number', default: 1.0, min: 0.5, max: 5.0, step: 0.5 },
        ],
    },
    {
        id: 'edge', label: '边属性', icon: '🔗',
        params: [
            { key: 'color', label: '颜色', type: 'color', default: '#000000' },
            { key: 'arrowhead', label: '箭头样式', type: 'select', options: ['normal', 'dot', 'diamond', 'odiamond', 'box', 'open', 'vee', 'none'], default: 'normal' },
            { key: 'style', label: '线条样式', type: 'select', options: ['solid', 'dashed', 'dotted', 'bold'], default: 'solid' },
            { key: 'penwidth', label: '线条宽度', type: 'number', default: 1.0, min: 0.5, max: 5.0, step: 0.5 },
            { key: 'fontsize', label: '标签字号', type: 'number', default: 10, min: 6, max: 24, step: 1 },
            { key: 'fontcolor', label: '标签字色', type: 'color', default: '#000000' },
        ],
    },
    {
        id: 'cluster', label: '集群属性', icon: '📦',
        params: [
            { key: 'style', label: '样式', type: 'select', options: ['solid', 'filled', 'dashed', 'dotted', 'rounded', 'filled,rounded'], default: 'solid' },
            { key: 'color', label: '边框色', type: 'color', default: '#000000' },
            { key: 'bgcolor', label: '背景色', type: 'color', default: '#ffffff' },
            { key: 'penwidth', label: '边框宽度', type: 'number', default: 1.0, min: 0.5, max: 5.0, step: 0.5 },
            { key: 'fontsize', label: '标题字号', type: 'number', default: 14, min: 8, max: 36, step: 1 },
        ],
    },
]

// ── Mermaid ──

export const MERMAID_PARAMS: ParamGroup[] = [
    {
        id: 'theme', label: '主题', icon: '🎨',
        params: [
            { key: 'theme', label: '主题', type: 'select', options: ['default', 'neutral', 'dark', 'forest', 'base'], default: 'neutral' },
            { key: 'fontFamily', label: '字体', type: 'select', options: ['Inter, sans-serif', 'Arial, sans-serif', 'Courier New, monospace', 'Georgia, serif'], default: 'Inter, sans-serif' },
        ],
    },
    {
        id: 'flowchart', label: '流程图', icon: '📊',
        params: [
            { key: 'curve', label: '连线曲线', type: 'select', options: ['basis', 'linear', 'cardinal', 'monotoneX', 'monotoneY', 'natural', 'step', 'stepAfter', 'stepBefore'], default: 'basis' },
            { key: 'nodeSpacing', label: '节点间距', type: 'number', default: 50, min: 10, max: 200, step: 10 },
            { key: 'rankSpacing', label: '层级间距', type: 'number', default: 50, min: 10, max: 200, step: 10 },
            { key: 'padding', label: '节点内边距', type: 'number', default: 15, min: 0, max: 50, step: 5 },
        ],
    },
    {
        id: 'themeVariables', label: '配色', icon: '🎭',
        params: [
            { key: 'primaryColor', label: '主色', type: 'color', default: '#4C78A8' },
            { key: 'primaryTextColor', label: '主文字色', type: 'color', default: '#ffffff' },
            { key: 'lineColor', label: '连线色', type: 'color', default: '#333333' },
            { key: 'secondaryColor', label: '次色', type: 'color', default: '#EACA06' },
            { key: 'tertiaryColor', label: '三级色', type: 'color', default: '#ffffff' },
        ],
    },
]

// ── D2 ──

export const D2_PARAMS: ParamGroup[] = [
    {
        id: 'layout', label: '布局', icon: '📐',
        params: [
            { key: 'direction', label: '方向', type: 'select', options: ['right', 'down', 'left', 'up'], default: 'right' },
        ],
    },
    {
        id: 'style', label: '全局样式', icon: '🎨',
        params: [
            { key: 'fill', label: '默认填充色', type: 'color', default: '#f5f5f5' },
            { key: 'stroke', label: '默认边框色', type: 'color', default: '#cccccc' },
            { key: 'font-size', label: '字号', type: 'number', default: 14, min: 8, max: 36, step: 1 },
            { key: 'bold', label: '粗体', type: 'boolean', default: false },
        ],
    },
]

// ── PlantUML ──

export const PLANTUML_PARAMS: ParamGroup[] = [
    {
        id: 'skinparam', label: '全局皮肤', icon: '🎨',
        params: [
            { key: 'backgroundColor', label: '背景色', type: 'color', default: '#FFFFFF' },
            { key: 'handwritten', label: '手绘风格', type: 'boolean', default: false },
            { key: 'shadowing', label: '阴影', type: 'boolean', default: true },
            { key: 'roundcorner', label: '圆角', type: 'number', default: 0, min: 0, max: 25, step: 5 },
            { key: 'defaultFontSize', label: '默认字号', type: 'number', default: 13, min: 8, max: 24, step: 1 },
        ],
    },
    {
        id: 'sequence', label: '时序图', icon: '📋',
        params: [
            { key: 'sequenceArrowThickness', label: '箭头粗细', type: 'number', default: 1, min: 1, max: 5, step: 1 },
            { key: 'sequenceParticipant', label: '参与者样式', type: 'select', options: ['underline', 'bold'], default: 'underline' },
        ],
    },
    {
        id: 'class', label: '类图 / 组件图', icon: '🏗️',
        params: [
            { key: 'componentStyle', label: '组件样式', type: 'select', options: ['rectangle', 'uml2'], default: 'rectangle' },
            { key: 'classAttributeIconSize', label: '属性图标大小', type: 'number', default: 0, min: 0, max: 20, step: 2 },
        ],
    },
]

// ── Registry ──

import type { GraphEngine } from './index'

export const ENGINE_PARAM_SCHEMAS: Record<GraphEngine, ParamGroup[]> = {
    graphviz: GRAPHVIZ_PARAMS,
    mermaid: MERMAID_PARAMS,
    d2: D2_PARAMS,
    plantuml: PLANTUML_PARAMS,
}
