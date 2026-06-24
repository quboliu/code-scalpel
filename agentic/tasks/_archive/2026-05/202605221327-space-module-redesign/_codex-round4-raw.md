1. 【阻塞】第 2.2 节的判断基本成立：在当前注册链路里，Live 中未给 `usePlateEditor`/`Plate` 提供 `override.components`/`components`，只给了 `plugins` 与 `value`，所以 Plate 渲染走默认 element 组件路径。证据：`MARKDOWN_EDITOR_PLUGINS` 定义和使用点 `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts:19-78`, `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx:130-133`, 以及 `renderElement` 在非 `code_block` 时直接返回 `PlateElement`（未改 tag）`web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx:65-74`；核心渲染链也明确走 `plugin.render.node || PlateElement`，`PlateElement` 默认 `as="div"` `web/app/node_modules/@udecode/plate-core/dist/react/index.mjs:3163-3168,3235-3244,2835-2844`。  
   因此“全是 div”在当前配置下是成立的（没有针对大多数 plugin key 的自定义 semantic component）。

2. 【阻塞】第 2.3 节链路成立：Things CSS 主要是语义标签选择器，Live 容器虽然有 `things` / `markdown-preview-view` / `markdown-rendered` class，但并未按 `data-slate-*` 针对 `Plate` DOM 做选择器匹配；例如 `.things-markdown .markdown-rendered h1...h6`, `p`, `blockquote`, `table`, `code`, `pre` 等。证据：`web/app/src/styles/obsidian-things-scoped.css:1978-1980`, `2003-2007`, `2034-2057`, `2062-2066`, `2098-2113`, `2128-2130`。  
   对照读模式，`MarkdownEditor` 在 `read` 分支直接用 `MarkdownView` 渲染，天然由 markdown→DOM 语义标签触发 CSS，支持你在提案里的对比结论。证据：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx:167-172`。

3. 【建议】第 3 节“完整 type 列表（按当前 `_lib/markdown.ts` 注册展开）”如下。  
   元素类（含嵌套关系）：
   - `p`（段落）——由 `BasicElementsPlugin` 引入的 `ParagraphPlugin` 提供；同时 mdast 映射也明确 `p -> paragraph` 与 `paragraph -> p`。证据：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts:19-10,25`, `web/app/node_modules/@udecode/plate-basic-elements/dist/react/index.mjs:1-9`, `web/app/node_modules/@udecode/plate-markdown/dist/index.mjs:623-667`
   - `h1/h2/h3/h4/h5/h6`——`HeadingPlugin` 中通过 `HEADING_KEYS` 动态生成六级。证据：`web/app/node_modules/@udecode/plate-heading/dist/react/index.mjs:11-17,40-43`; `web/app/node_modules/@udecode/plate-heading/dist/react/index.mjs:64-65,500?`（通过 `markdown.ts` 引入）。  
   - `blockquote`——`BlockquotePlugin`。证据：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts:19-27`; `web/app/node_modules/@udecode/plate-block-quote/dist/react/index.mjs:21-23,38-53`
   - `code_block`（容器）+ `code_line` + `code_syntax`（内部分层/leaf）。证据：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts:27`; `web/app/node_modules/@udecode/plate-code-block/dist/react/index.mjs:500-505`; `web/app/node_modules/@udecode/plate-code-block/dist/index.mjs:523-530`
   - `hr`（void）。证据：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts:29`; `web/app/node_modules/@udecode/plate-horizontal-rule/dist/react/index.mjs:6-9`
   - `a`（inline）。证据：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts:30`; `web/app/node_modules/@udecode/plate-link/dist/react/index.mjs`（`BaseLinkPlugin`）以及 base 定义 `isElement/isInline`。证据：`web/app/node_modules/@udecode/plate-link/dist/index.mjs:381-387,382-386`
   - `table`（容器）→ `tr` → `td` / `th`（含属性）。证据：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts:31-34`; `web/app/node_modules/@udecode/plate-table/dist/react/index.mjs:3067-3070,3075?`; `web/app/node_modules/@udecode/plate-table/dist/index.mjs:3012-3025,3043-3064`
   - `list`（容器）→ `ul`/`ol` + `li` + `lic`（列表项内容容器）。证据：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts:35-38`; `web/app/node_modules/@udecode/plate-list/dist/react/index.mjs:1721-1741`; `web/app/node_modules/@udecode/plate-list/dist/index.mjs:904-953`
   - `code_line`、`code_syntax` 与 `code_block` 的关系上面已列。
   - mark 类型（需补齐在 component map 的 mark 侧）：
     - `bold`、`code`、`italic`、`underline`（已在提案示例列出）
     - `strikethrough`（在 `BasicMarksPlugin` 下沉）
     - `subscript`、`superscript`（目前在 `BasicMarksPlugin` 聚合内，但提案图列里缺失）  
     证据：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts:20-24`; `web/app/node_modules/@udecode/plate-basic-marks/dist/react/index.mjs:9-13,165-195`, `285-295`

   结论：提案 3 还缺 `list` 容器、`lic`、`code_syntax`、`subscript`、`superscript` 的显式纳入校验。  

4. 【建议】第 4 节：`hidden children` 在 component map 场景下仍建议保留，且位置应从 `renderElement` 边路由改到 `override.components` 中 `code_block` 的函数里；因为注释里已有“不能删掉 `props.children` 否则 Slate 光标路径丢失”。证据：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx:65-93` 与 `79-92` 的说明。  
   可执行写法（伪代码）：
   ```
   const codeComponents = {
     code_block: (props) => {
       const element = props.element as any
       const lang = element.lang?.toLowerCase()
       if (!lang || !GRAPH_ENGINES[lang]) return <PlateElement {...props} as="pre" />
       return (
         <PlateElement {...props} as="pre">
           <div contentEditable={false}>
             <GraphRenderer engine={GRAPH_ENGINES[lang]} source={getCodeBlockSource(element.children)} errorMode="summary" />
           </div>
           <span style={{ display: "none" }}>{props.children}</span>
         </PlateElement>
       )
     },
   }
   const editor = usePlateEditor({ plugins: MARKDOWN_EDITOR_PLUGINS, value: initialValue, override: { components: codeComponents } })
   ```
   并移除 `renderElement={renderCodeElement}`。证据：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx:130-157`, `130-133` 当前 usePlateEditor，`130-157` 当前 renderElement 用法。

5. 【可选】第 5 节：`PlateLeaf` 的 `as` 可直接切语义标签，且是推荐做法，不必强行 `<strong>{children}</strong>`。证据：类型层 `as?: T` 且默认 `span`（`T='span'`）；实现层 `PlateLeaf` 也是默认 `Tag = "span"`。证据：`web/app/node_modules/@udecode/plate-core/dist/react/index.d.ts:1634-1650`, `web/app/node_modules/@udecode/plate-core/dist/react/index.mjs:2866-2869`。  
   结合 mark 渲染链，`plugin.render.leaf` 存在时会走其组件；不存在时回退 `PlateLeaf`，所以 `<PlateLeaf {...props} as="strong" />` 会生效。证据：`web/app/node_modules/@udecode/plate-core/dist/react/index.mjs:2875-2886`.

6. 【可选】第 6 节：未看到可直接复用的现成 “markdown-components” 一口价组件包；当前工程依赖里是 `@udecode/plate*` 插件体系，不含 `@udecode/plate-ui` 或 `markdown-components` 包。证据：`web/app/package.json:36-50`; `web/app/package.json:14-17`; `web/app/node_modules/@udecode/plate-markdown/package.json:24-30`; `web/app/node_modules/@udecode/plate-list/package.json:21-33`.  
   方案 E 可以理解为“无官方现成一站式 map 包可直接落地”，只能走 `override.components` 自建 map（或自己抽公共组件文件）。

总体结论：**方案 A 可执行**。理由：源码链路已确认 `div` 回退是造成样式失配的主因，`Plate` 原生支持 `override.components + PlateLeaf/PlateElement.as`；按完整 plugin key 清单补齐 map 并将 `code_block` 渲染并入组件映射后可对齐 Things 语义样式。
