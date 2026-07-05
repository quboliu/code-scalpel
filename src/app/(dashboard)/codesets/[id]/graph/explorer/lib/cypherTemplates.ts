// 预置参数化 Cypher 模板：${param} 占位，运行前经表单替换。
// 注意后端 /graph/query 只读校验 + 强制 $projectId 引用 + 200 行上限。
export interface CypherTemplate {
    key: string
    label: string
    cypher: string
    params: Array<{ name: string; label: string; placeholder: string }>
}

export const CYPHER_TEMPLATES: CypherTemplate[] = [
    {
        key: 'callchain',
        label: '函数的 N 层调用链',
        cypher: 'MATCH p = (f {project_id: $projectId})-[:CALLS*1..${depth}]->(g)\nWHERE f.name = ${name}\nRETURN [n IN nodes(p) | n.name] AS chain, length(p) AS depth\nORDER BY depth LIMIT 50',
        params: [
            { name: 'name', label: '函数名', placeholder: 'NewReader' },
            { name: 'depth', label: '深度', placeholder: '3' },
        ],
    },
    {
        key: 'callers',
        label: '谁调用了它',
        cypher: 'MATCH (caller)-[:CALLS]->(f {project_id: $projectId})\nWHERE f.name = ${name}\nRETURN caller.name AS caller, caller.qualified_name AS qualified_name, [l IN labels(caller) WHERE l <> \'Entity\'][0] AS type\nLIMIT 100',
        params: [{ name: 'name', label: '函数名', placeholder: 'Scan' }],
    },
    {
        key: 'top-complex',
        label: '复杂度 Top 函数',
        cypher: 'MATCH (f:Function {project_id: $projectId})\nWHERE f.complexity IS NOT NULL\nRETURN f.name AS name, f.complexity AS complexity, f.file AS file\nORDER BY f.complexity DESC LIMIT ${limit}',
        params: [{ name: 'limit', label: '数量', placeholder: '20' }],
    },
    {
        key: 'iface-impl',
        label: '接口的实现',
        cypher: 'MATCH (t)-[:IMPLEMENTS]->(i:Interface {project_id: $projectId})\nWHERE i.name = ${name}\nRETURN t.name AS implementor, t.qualified_name AS qualified_name LIMIT 100',
        params: [{ name: 'name', label: '接口名', placeholder: 'Appender' }],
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
