# Live 模式 Things 主题对齐 —— v2 收口方案（三方收口稿）

发起：claude（worktree 主代理）
评审：agy（`_agy-round4-raw.md`） + codex spark（`_codex-round4-raw.md`）
日期：2026-05-23

本稿是 v1（`_live-preview-round4-proposal.md`）经 agy + codex 两边独立评审后的**收口稿**。已合并、已交叉验证（grep + 源码读），下文每条都标注证据来源。

---

## 1. 三方一致认同的根因（双盲确认）

| 结论 | 双方证据 |
|---|---|
| Plate 0.48 默认 `PlateElement` 渲染 `<div>` | agy: `node_modules/@udecode/plate-core/dist/react/index.mjs:2835` `as: Tag = "div"`；codex: 同上 + `2835-2844` |
| Plate 0.48 默认 `PlateLeaf` 渲染 `<span>` | agy + codex 双方均引用 `index.mjs:2866-2869` |
| 未配 `components` 时 element/leaf 渲染统一 fallback | agy + codex 双方均引用 `index.mjs:3167` `plugin.render?.node ?? PlateElement` |
| Things CSS 全部针对真语义标签 `h1/table/blockquote/code/pre/ul` 等 | claude v1 已 grep 锁定 `obsidian-things-scoped.css` 2187 行全部如此 |
| 当前 `_lib/markdown.ts` 与 `MarkdownEditor.tsx` 未传 `components` | claude + codex 均确认 |

**因果链**：Plate 出 `<div>/<span>` → Things CSS 找 `<h1>/<code>` → 一条规则也不命中 → Live 退化纯文本流。

---

## 2. v1 评审收口后的修订项

### 2.1 矛盾点裁决

| 争议 | 裁决 | 证据 |
|---|---|---|
| agy 阻塞：「StrikethroughPlugin 没注册要补」 | **驳回**。BasicMarksPlugin 已聚合 Strikethrough/Sub/Sup | `node_modules/@udecode/plate-basic-marks/dist/react/index.mjs:285-295` BasicMarksPlugin 的 plugins 数组明列 BoldPlugin / CodePlugin / ItalicPlugin / **StrikethroughPlugin** / SubscriptPlugin / SuperscriptPlugin / UnderlinePlugin |
| codex 补充：要纳入 `lic / code_syntax / subscript / superscript / list` | **采纳** | plate-list 注册 `ul/ol/li/lic/list` 五个 key（`plate-list/dist/react/index.mjs:870-910`）；plate-code-block 注册 `code_block/code_line/code_syntax`（`plate-code-block/dist/react/index.mjs:392-400`） |
| API 是 `override.components` 还是顶层 `components` | **顶层 `components`** | `plate-core/dist/react/index.d.ts:343-357` `WithPlateOptions` 直接挂顶层 `components` 字段，类型注释明示 |
| agy 优化方案 E `withProps(PlateElement, { as: 'h1' })` | **采纳** | 标准 Plate 写法；评审中 agy 提供完整模板 |

### 2.2 v1 漏掉的项（v2 全部补齐）

| 漏项 | 来源 |
|---|---|
| h3 / h4 / h5 / h6 | agy 阻塞 |
| code_line（code_block 内部行容器） | codex 补充 |
| code_syntax（leaf，prism token） | codex 补充 |
| lic（li 内容容器） | codex 补充 |
| subscript / superscript（marks） | codex 补充 |

### 2.3 v1 可裁掉的项

| 项 | 处置 | 原因 |
|---|---|---|
| `img: ImageElement` | **删除** | 未注册 ImagePlugin，markdown 中的图片走 inline image fallback 或不渲染。若后续需要支持图片再补 |

---

## 3. 最终方案 A（v2 收口版）

### 3.1 新增文件：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown-components.tsx`

```tsx
'use client'

import { PlateElement, PlateLeaf, withProps } from '@udecode/plate-core/react'
import type { ReactNode } from 'react'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'

const GRAPH_ENGINES: Record<string, GraphEngine> = {
    mermaid: 'mermaid',
    graphviz: 'graphviz',
    dot: 'graphviz',
    d2: 'd2',
}

function getCodeBlockSource(children: unknown): string {
    if (!Array.isArray(children)) return ''
    const lines: string[] = []
    for (const row of children as Array<{ children?: Array<{ text?: string }> }>) {
        if (row && Array.isArray(row.children)) {
            lines.push((row.children[0]?.text ?? '').toString())
        }
    }
    return lines.join('\n')
}

/**
 * code_block 必须自定义，原因：
 * 1) Things CSS 需要 `<pre><code>` 结构（`.markdown-preview-view pre code`），
 *    Plate 默认是 `<pre><span code_line>`，不命中。我们多包一层 `<code>`。
 * 2) Live 模式下 mermaid/d2/graphviz fence 需要分流到 GraphRenderer。
 * 3) Slate 要求 element 渲染中必须保留 `props.children` 才能定位光标，
 *    分流分支需要把原始 children 以 `display:none` 形式挂在子树里，
 *    否则光标移入会抛 "Cannot find a DOM node for Slate node" 并崩溃。
 */
function CodeBlockElement(props: any) {
    const element = props.element as { lang?: string; children?: unknown }
    const lang = element.lang?.toLowerCase()

    if (lang && GRAPH_ENGINES[lang]) {
        const source = getCodeBlockSource(element.children)
        const engine = GRAPH_ENGINES[lang]
        return (
            <PlateElement {...props} as="pre">
                <code
                    contentEditable={false}
                    className={`language-${lang}`}
                    suppressContentEditableWarning
                >
                    <GraphRenderer engine={engine} source={source} errorMode="summary" />
                </code>
                <span style={{ display: 'none' }}>{props.children}</span>
            </PlateElement>
        )
    }

    return (
        <PlateElement {...props} as="pre">
            <code className={lang ? `language-${lang}` : undefined}>
                {props.children}
            </code>
        </PlateElement>
    )
}

export const MARKDOWN_COMPONENTS = {
    // —— elements（按 plate 注册 key 一一对应）——
    p:          withProps(PlateElement, { as: 'p' }),
    h1:         withProps(PlateElement, { as: 'h1' }),
    h2:         withProps(PlateElement, { as: 'h2' }),
    h3:         withProps(PlateElement, { as: 'h3' }),
    h4:         withProps(PlateElement, { as: 'h4' }),
    h5:         withProps(PlateElement, { as: 'h5' }),
    h6:         withProps(PlateElement, { as: 'h6' }),
    blockquote: withProps(PlateElement, { as: 'blockquote' }),
    hr:         withProps(PlateElement, { as: 'hr' }),
    a:          withProps(PlateElement, { as: 'a' }),
    table:      withProps(PlateElement, { as: 'table' }),
    tr:         withProps(PlateElement, { as: 'tr' }),
    td:         withProps(PlateElement, { as: 'td' }),
    th:         withProps(PlateElement, { as: 'th' }),
    ul:         withProps(PlateElement, { as: 'ul' }),
    ol:         withProps(PlateElement, { as: 'ol' }),
    li:         withProps(PlateElement, { as: 'li' }),
    // lic 是 plate-list 内部 li 内容容器，保留 div 即可（things css 没有 lic 专属规则）
    // code_block + code_line：代码块自定义；code_line 包一层 <span> 以接近 read 模式语义
    code_block: CodeBlockElement,
    code_line:  withProps(PlateElement, { as: 'span' }),

    // —— marks ——
    bold:          withProps(PlateLeaf, { as: 'strong' }),
    italic:        withProps(PlateLeaf, { as: 'em' }),
    code:          withProps(PlateLeaf, { as: 'code' }),
    underline:     withProps(PlateLeaf, { as: 'u' }),
    strikethrough: withProps(PlateLeaf, { as: 'del' }),
    subscript:     withProps(PlateLeaf, { as: 'sub' }),
    superscript:   withProps(PlateLeaf, { as: 'sup' }),
    // code_syntax 是 prism 高亮 leaf，保留 span（things css 不针对该 leaf，prism 类名仍生效）
}
```

### 3.2 `_lib/markdown.ts` 改动（小）

仅一行新增 export，便于 components 共享。无需新增插件、无需删插件。

### 3.3 `_components/editors/MarkdownEditor.tsx` 改动

- 移除 `renderCodeElement` 函数和 `<Plate renderElement={...}>`（旧旁路）
- `usePlateEditor` 调用补一个 `components: MARKDOWN_COMPONENTS`
- Live 外层 wrapper 保留上一轮的 `things-markdown theme-light fancy-code fancy-highlight heading-underline-color` + `markdown-reading-view` + `markdown-preview-view markdown-rendered` 三层 class —— 现在 CSS 选择器终于能找到 `<h1>/<table>/<strong>` 等真标签

预计净改动：删 ~30 行（renderCodeElement 整段），加 ~5 行（components 引用 + 配置）。

### 3.4 golden 测试新增

`web/app/src/__tests__/space/markdown-roundtrip.test.ts` 已经覆盖 markdown↔Slate 往返。要额外加一份**DOM 渲染断言**测试：

```ts
// markdown-live-render.test.tsx
test('live editor renders semantic tags for things CSS to match', () => {
    const md = `# 标题\n\n**粗** \`code\` ~~删~~\n\n| a | b |\n|---|---|\n| 1 | 2 |\n`
    const { container } = render(<MarkdownEditor mode="live" content={md} draft={md} ... />)
    expect(container.querySelector('h1')).toBeTruthy()
    expect(container.querySelector('strong')).toBeTruthy()
    expect(container.querySelector('code')).toBeTruthy()
    expect(container.querySelector('del')).toBeTruthy()
    expect(container.querySelector('table')).toBeTruthy()
})
```

这是**症状级**测试 —— 不查 plate 内部状态，直接断言"用户看到的 DOM 有真标签"，避免下一次回归再被"build 通过但视觉退化"骗一次。

---

## 4. 验收硬要求（必须全部满足才算通过）

1. **视觉对比截图**：同一份 `profile-card.md`，Live 与 Read 切换不超过 5px 差异（除编辑光标）。差异由用户拍板。
2. **DOM 断言**：Live 模式产物 DOM 必须出现 `<h1> <h2> <strong> <em> <code> <del> <pre> <table> <tr> <td> <ul> <li> <blockquote>` 真标签。
3. **golden 不破**：`markdown-roundtrip.test.ts` 现有 9 case 全过；新增 `markdown-live-render` 至少 5 断言通过。
4. **不再有 div fallback**：grep 编辑器输出，不应出现 `data-slate-type="h1"` 但外层是 `<div>` 的组合 —— 应当是 `<h1 data-slate-type="h1">`。
5. **code_block 光标安全**：把光标用键盘移入图表代码块，**不允许**控制台出现 `Cannot find a DOM node for Slate node`。

---

## 5. 风险与回滚

| 风险 | 概率 | 处理 |
|---|---|---|
| `lic` 容器要不要语义化？默认 div 是否会破坏 li 内段落布局 | 低 | 保留默认 div；如出现段落塞挤，再补 `lic: withProps(PlateElement, { as: 'div' })` 显式声明 |
| `code_line` 包一层 span，是否破坏代码块行高 | 中 | Things CSS 对 pre code 已有规则，不针对 code 内部 span。验证看视觉 |
| 链接 `<a>` 渲染没有 href —— PlateElement.as="a" 不带 href | 中 | 视觉对齐够用；编辑能力没 a 标签 click 跳转。后续需要再补 LinkElement 自定义 |
| 图片元素：plate-markdown 解析 `![alt](url)` 时若 ImagePlugin 缺失，可能退化为段落 | 低 | 本任务范围内不处理，落 06-review-feedback 留 follow-up |

**回滚方案**：单提交内 commit，回滚一条命令 `git revert <hash>`。无 schema/接口/数据迁移。

---

## 6. 落地节奏

1. **请你拍板本 v2 方案**（go / no-go / 调整哪一条）
2. 派 codex spark 在 worktree 实施
3. 实施完我做症状级验证（视觉截图 + DOM 断言测试）
4. agy 做终评
5. 三方过关后 commit `fix(space): rework round 4 — live preview semantic components for things theme`，并 push

---

## 附：评审产物文件

| 文件 | 内容 |
|---|---|
| `_live-preview-round4-proposal.md` | v1 提案 |
| `_agy-round4-raw.md` | agy 评审原文 130 行 |
| `_codex-round4-raw.md` | codex spark 评审原文 54 行 |
| `_live-preview-round4-proposal-v2.md` | 本文（v2 收口稿） |
