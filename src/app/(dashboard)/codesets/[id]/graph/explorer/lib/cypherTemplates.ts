// 预置参数化 Cypher 模板：${param} 占位，运行前经表单替换。
// 注意后端 /graph/query 只读校验 + 强制 $projectId 引用 + 200 行上限。
// labelKey/param.labelKey 是 messages/* 的 graph.* 翻译键，由 ConsoleDrawer 用
// useTranslations('graph') 解析；本文件不持有任何用户可见文案。
export interface CypherTemplate {
    key: string
    labelKey: string
    cypher: string
    params: Array<{ name: string; labelKey: string; placeholder: string }>
}

export const CYPHER_TEMPLATES: CypherTemplate[] = [
    {
        key: 'callchain',
        labelKey: 'tplCallchainLabel',
        cypher: 'MATCH p = (f {project_id: $projectId})-[:CALLS*1..${depth}]->(g)\nWHERE f.name = ${name}\nRETURN [n IN nodes(p) | n.name] AS chain, length(p) AS depth\nORDER BY depth LIMIT 50',
        params: [
            { name: 'name', labelKey: 'tplCallchainParamName', placeholder: 'NewReader' },
            { name: 'depth', labelKey: 'tplCallchainParamDepth', placeholder: '3' },
        ],
    },
    {
        key: 'callers',
        labelKey: 'tplCallersLabel',
        cypher: 'MATCH (caller)-[:CALLS]->(f {project_id: $projectId})\nWHERE f.name = ${name}\nRETURN caller.name AS caller, caller.qualified_name AS qualified_name, [l IN labels(caller) WHERE l <> \'Entity\'][0] AS type\nLIMIT 100',
        params: [{ name: 'name', labelKey: 'tplCallersParamName', placeholder: 'Scan' }],
    },
    {
        key: 'top-complex',
        labelKey: 'tplTopComplexLabel',
        cypher: 'MATCH (f:Function {project_id: $projectId})\nWHERE f.complexity IS NOT NULL\nRETURN f.name AS name, f.complexity AS complexity, f.file AS file\nORDER BY f.complexity DESC LIMIT ${limit}',
        params: [{ name: 'limit', labelKey: 'tplTopComplexParamLimit', placeholder: '20' }],
    },
    {
        key: 'iface-impl',
        labelKey: 'tplIfaceImplLabel',
        cypher: 'MATCH (t)-[:IMPLEMENTS]->(i:Interface {project_id: $projectId})\nWHERE i.name = ${name}\nRETURN t.name AS implementor, t.qualified_name AS qualified_name LIMIT 100',
        params: [{ name: 'name', labelKey: 'tplIfaceImplParamName', placeholder: 'Appender' }],
    },
]

// ${param} 替换：数字原样、其余带引号转义。$projectId 由后端注入，不在此替换。
export function renderTemplate(template: CypherTemplate, values: Record<string, string>): string {
    let cypher = template.cypher
    for (const param of template.params) {
        const raw = (values[param.name] || '').trim()
        const rendered = /^\d+$/.test(raw) ? raw : `'${raw.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`
        cypher = cypher.replaceAll(`\${${param.name}}`, rendered)
    }
    return cypher
}
