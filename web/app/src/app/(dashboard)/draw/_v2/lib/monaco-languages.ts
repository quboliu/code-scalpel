/**
 * Monaco 自定义语法高亮 —— mermaid / dot (graphviz) / d2 / plantuml。
 *
 * 不追求完整 LSP；只要关键字、注释、字符串、操作符有颜色，比 plaintext 黑乎乎好看就行。
 * Monaco 的 Monarch tokenizer：https://microsoft.github.io/monaco-editor/monarch.html
 */

type Monaco = typeof import('monaco-editor')

let registered = false

export function registerDrawLanguages(monaco: Monaco) {
    if (registered) return
    registered = true

    // ── mermaid ────────────────────────────────────────────────
    monaco.languages.register({ id: 'mermaid' })
    monaco.languages.setMonarchTokensProvider('mermaid', {
        tokenizer: {
            root: [
                [
                    /\b(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|mindmap|journey|gitGraph|timeline|requirementDiagram)\b/,
                    'keyword',
                ],
                [/\b(TD|TB|BT|LR|RL|subgraph|end|class|click|style|linkStyle)\b/, 'keyword.modifier'],
                [/%%.*$/, 'comment'],
                [/"[^"]*"/, 'string'],
                [/-->|---|==>|===|-.->|-\.-|<-->|<--|<==|<-\.-|\.->/, 'operator'],
                [/[A-Za-z_][\w-]*/, 'identifier'],
                [/[{}()\[\]]/, '@brackets'],
                [/[;,]/, 'delimiter'],
                [/\d+/, 'number'],
            ],
        },
    })

    // ── dot (graphviz) ─────────────────────────────────────────
    monaco.languages.register({ id: 'dot' })
    monaco.languages.setMonarchTokensProvider('dot', {
        keywords: ['digraph', 'graph', 'subgraph', 'strict', 'node', 'edge'],
        tokenizer: {
            root: [
                [/\b(digraph|graph|subgraph|strict|node|edge)\b/, 'keyword'],
                [/\/\/.*$/, 'comment'],
                [/\/\*/, 'comment', '@blockcomment'],
                [/#.*$/, 'comment'],
                [/"[^"]*"/, 'string'],
                [/->|--/, 'operator'],
                [/[A-Za-z_][\w]*/, 'identifier'],
                [/[{}()\[\]]/, '@brackets'],
                [/[=,;]/, 'delimiter'],
                [/\d+(\.\d+)?/, 'number'],
            ],
            blockcomment: [
                [/[^*\/]+/, 'comment'],
                [/\*\//, 'comment', '@pop'],
                [/[*\/]/, 'comment'],
            ],
        },
    })

    // ── d2 ─────────────────────────────────────────────────────
    monaco.languages.register({ id: 'd2' })
    monaco.languages.setMonarchTokensProvider('d2', {
        tokenizer: {
            root: [
                [/\b(shape|style|near|direction|width|height|fill|stroke|tooltip|link)\b/, 'keyword'],
                [/#.*$/, 'comment'],
                [/"[^"]*"/, 'string'],
                [/->|<-|<->|--/, 'operator'],
                [/\{|\}/, '@brackets'],
                [/[A-Za-z_][\w-]*/, 'identifier'],
                [/[:;,]/, 'delimiter'],
                [/\d+(\.\d+)?/, 'number'],
            ],
        },
    })

    // ── plantuml ───────────────────────────────────────────────
    monaco.languages.register({ id: 'plantuml' })
    monaco.languages.setMonarchTokensProvider('plantuml', {
        tokenizer: {
            root: [
                [/@(startuml|enduml|startmindmap|endmindmap|startgantt|endgantt)\b/, 'keyword.tag'],
                [
                    /\b(actor|participant|database|queue|boundary|control|entity|collections|usecase|node|component|interface|cloud|package|rectangle|class|abstract|interface|enum|state|start|stop|end|if|then|else|elseif|endif|switch|case|endswitch|while|endwhile|repeat|until|fork|again|note|left|right|over|of|as|skin|skinparam|hide|show|title)\b/,
                    'keyword',
                ],
                [/'.*$/, 'comment'],
                [/\/'/, 'comment', '@blockcomment'],
                [/"[^"]*"/, 'string'],
                [/-->|->|<--|<-|\.\.>|<\.\.|==>|<==|\.\.|--/, 'operator'],
                [/[{}()\[\]]/, '@brackets'],
                [/[A-Za-z_][\w]*/, 'identifier'],
                [/[:|;,]/, 'delimiter'],
            ],
            blockcomment: [
                [/[^'\/]+/, 'comment'],
                [/'\//, 'comment', '@pop'],
                [/[\/']/, 'comment'],
            ],
        },
    })
}
