本项 Markdown Live 模式 Things 主题对齐与 GFM 表格的代码评审结果如下。本评审严格基于当前分支 `feat/space-module-redesign` 的源码与实际改动进行核对，不凭空推断，全部给出具体文件与行号证据。

---

### 1. Things 主题是否真的接上了？
*   **对比结论**：**已完整对齐。** 外层 class wrapper 串与 DOM 层次结构与 `MarkdownView` 保持了高度一致，read 模式的核心子层均已补齐。
*   **具体证据**：
    *   **Live 编辑器外层容器**：在 [MarkdownEditor.tsx:L134-138](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx#L134-L138) 中：
        ```tsx
        return (
            <div className="things-markdown theme-light fancy-code fancy-highlight heading-underline-color h-full overflow-auto bg-background">
                <div className="markdown-reading-view">
                    <div className="markdown-preview-view markdown-rendered">
        ```
    *   **Read 模式渲染器**：在 [MarkdownView.tsx:L307-310](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/components/doc-collection/MarkdownView.tsx#L308-L310) 中：
        ```tsx
        return (
            <div className={['things-markdown theme-light fancy-code fancy-highlight heading-underline-color', compact ? 'compact-markdown' : '', className].filter(Boolean).join(' ')}>
                <div className="markdown-reading-view">
                    <div className="markdown-preview-view markdown-rendered">
        ```
    *   **分流与对齐分析**：
        1. 外层 Things 主题核心类名 `things-markdown theme-light fancy-code fancy-highlight heading-underline-color` 串完整，无任何遗漏。
        2. 成功补充了 `markdown-reading-view` 和 `markdown-preview-view markdown-rendered` 两层关键子 DOM。这两层是 Things 样式表中针对 headings、lists 和 tables 进行深度定制的核心选择器前缀。
        3. 编辑器特有的 `h-full overflow-auto bg-background` 等布局类名被合理放置在最外层，不影响 Things 样式的生效。
*   **评审意见**：
    *   **【可选】[MarkdownEditor.tsx:L135](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx#L135)**：Live 编辑器未向外暴露 `compact` 排版选项（即 `compact-markdown` 类名）。尽管一般空间编辑器不需要紧凑模式，但为保持 API 的完全对等，建议在后续迭代中支持该属性。

---

### 2. GFM 表格 / 删除线 / 任务列表是否会真的渲染？
*   **对比结论**：**GFM 表格可渲染；但删除线和任务列表存在编辑与渲染漏洞。**
*   **具体证据**：
    *   **remarkGfm 注入**：在 [markdown.ts:L17](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L17) 引入了 `remark-gfm`，并在 [markdown.ts:L39-43](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L39-L43) 中成功注入到 `MarkdownPlugin.configure` 中。
    *   **Table 插件注册**：在 [markdown.ts:L31-34](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L31-L34) 中注册了 `TablePlugin`, `TableRowPlugin`, `TableCellPlugin`, `TableCellHeaderPlugin`。这意味着 GFM 表格 `|---|` 将被正确解析为 Slate table 节点并渲染。
    *   **删除线（Strikethrough）支持**：虽然 `BasicMarksPlugin`（已在 [markdown.ts:L24](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L24) 注册）内部包含删除线渲染支持，但 `AutoformatPlugin`（[markdown.ts:L44-66](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L44-L66)）中**遗漏了删除线的自动格式化规则**（即键入 `~~` 时无法实时转换为富文本删除线）。
    *   **任务列表（Task List）支持**：`MARKDOWN_EDITOR_PLUGINS` 中**完全没有注册 TodoList/Task 相关的 Plate 插件**（如 `TodoListPlugin` 等）。这意味着 GFM 解析出的任务列表 `- [ ]` 节点在富文本编辑器中仅会退化为普通的列表项（`<li>`），无法正确显示复选框，也无法交互点击。
*   **评审意见**：
    *   **【建议】[markdown.ts:L44-66](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L44-L66)**：在 `AutoformatPlugin` 的 rules 中补充删除线的实时匹配：
        ```typescript
        { mode: 'mark', type: 'strikethrough', match: '~~' }
        ```
    *   **【阻塞】[markdown.ts:L19-38](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L19-L38)**：由于未安装与注册 Slate/Plate 的 TodoList/Checkbox 插件，Live 模式下输入 `- [ ]` 将彻底退化为普通无序列表，无法在编辑器里生成交互式复选框，这违背了 Things 主题中“任务列表与 Read 模式一致”的预期。需要引入并配置相应的任务列表渲染插件。

---

### 3. `renderCodeElement` 对图表 fence 的处理是否正确？
*   **对比结论**：**逻辑分流基本正确，但存在一个导致 React/Slate 核心运行时崩溃的严重缺陷，且缺少部分图表引擎支持。**
*   **具体证据**：
    *   **分流逻辑**：[MarkdownEditor.tsx:L65-74](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx#L65-L74) 正确拦截了 `code_block` 节点，并且当 `lang` 不在 `GRAPH_ENGINES` 时，安全退回到默认渲染器 `<PlateElement {...props} />`。
    *   **非编辑区控制**：在 [MarkdownEditor.tsx:L80](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx#L80) 确实包裹了 `<div contentEditable={false}>`，这能够有效阻止用户在 Live 模式下直接编辑图形渲染的 DOM 元素。
    *   **重大渲染缺陷（崩溃风险）**：
        在 [MarkdownEditor.tsx:L79-85](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx#L79-L85) 中：
        ```tsx
        return (
            <div contentEditable={false}>
                <PlateElement {...props} as="div">
                    <GraphRenderer engine={engine} source={source} errorMode="summary" />
                </PlateElement>
            </div>
        )
        ```
        **核心问题**：Slate 的数据节点是包含子节点（如 `code_line`）的非 void 节点。Slate 要求所有非 void 元素的渲染器**必须将 `props.children` 渲染到 DOM 中**。在这段代码里，由于向 `<PlateElement>` 传递了自定义的 `<GraphRenderer>` 作为子节点，导致 `props.children`（Slate 文本节点）被完全丢弃，未渲染在 DOM 树中。
        这会引发严重后果：一旦用户的光标移动到该图表块周围或进行删除操作，Slate 将无法在 DOM 中定位到文本节点，抛出致命的 **`"Cannot find a DOM node for Slate node"`** 异常并导致整个编辑器崩溃。
    *   **图表引擎不一致**：
        *   `MarkdownView` 渲染支持 `plantuml` [MarkdownView.tsx:L33](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/components/doc-collection/MarkdownView.tsx#L33) 和 `markmap` [MarkdownView.tsx:L238](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/components/doc-collection/MarkdownView.tsx#L238)。
        *   但在编辑器的 `GRAPH_ENGINES` 中 [MarkdownEditor.tsx:L30-35](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx#L30-L35)，**完全缺失了 `plantuml` 和 `markmap`**。导致在 Live 编辑器中这两个引擎的代码块只能退化为纯文本代码块显示。
*   **评审意见**：
    *   **【阻塞】[MarkdownEditor.tsx:L81-83](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx#L81-L83)**：必须妥善渲染 Slate 子节点以防崩溃。应当在 `<PlateElement>` 内部，将 `props.children` 塞入一个隐藏容器（如 `style={{ display: 'none' }}`）中保留在 DOM 树内：
        ```tsx
        return (
            <div contentEditable={false}>
                <PlateElement {...props} as="div">
                    <GraphRenderer engine={engine} source={source} errorMode="summary" />
                    <div style={{ display: 'none' }}>{props.children}</div>
                </PlateElement>
            </div>
        )
        ```
    *   **【建议】[MarkdownEditor.tsx:L30-35](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx#L30-L35)**：将 `plantuml` 补齐到编辑器的 `GRAPH_ENGINES` 映射表中。同时对 `markmap` 仿照 `MarkdownView` 挂载 `MarkmapDiagram` 渲染器，补齐图表全家桶，确保双向对称。

---

### 4. 改动是否绕过/抵消了 Things 主题？
*   **对比结论**：**完全合规。** 没有任何违规操作，改动十分干净。
*   **具体证据**：
    *   **Tailwind 子选择器**：全局搜索未发现在本次修改的文件中偷偷写入任何类似 `[&_h1]:...`、`[&_table]:...` 等自定义覆盖规则。
    *   **PLATE_STYLES 验证**：在 [MarkdownEditor.tsx:L48](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx#L48) 中：
        ```typescript
        const PLATE_STYLES = 'plate-editor min-h-[480px] w-full px-6 py-4 outline-none'
        ```
        此处的类名非常纯粹，只定义了容器宽高度、基础边距和轮廓，把所有实质性的版式样式（边框、字体、间距、高亮颜色等）全部交还给了外层的 Things CSS 样式表接管。
*   **评审意见**：
    *   **【无意见】** 本项修改非常规范，符合架构与用户硬性约束。

---

### 5. 遗留漏洞：Live 模式还差什么？
*   **对比结论**：**存在多项未对齐的遗留漏洞。** 由于编辑器反序列化和 Autoformat 阶段缺失了对 Obsidian 扩展语法的支持，以下功能在 Live 模式下均退化成了生硬的 Markdown 源码文本。
*   **具体证据**：
    *   **双向 WikiLink (`[[ ]]`)**：
        *   `MarkdownView` 采用 `remarkObsidianThings` [MarkdownView.tsx:L191](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/components/doc-collection/MarkdownView.tsx#L191) 将 `[[wiki]]` 节点转换为 `.internal-link` 的 `link` HTML 节点（见 [MarkdownView.tsx:L66-82](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/components/doc-collection/MarkdownView.tsx#L66-L82)）。
        *   但在编辑器中，[markdown.ts:L39](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L39) 并未配置此 remark 解析插件。导致 Live 模式下 `[[target]]` 只是被视作普通文本，用户无法在 Live 编辑器中享受到高亮跳转超链接视觉。
    *   **Obsidian 标签 (`#tag`)**：
        *   同样地，`#tag` 在 Live 模式下完全没有做特殊的 Leaf 节点包装和 `.tag` 样式挂载，渲染为纯粹的 `#tag` 原始文本，缺少 Things 主题好看的小胶囊视觉。
    *   **==高亮标黄==**：
        *   `MarkdownView` 会将其转译为 `<mark>` 标签。
        *   Live 编辑器中，未将其转换为 Slate mark 属性渲染，且 `AutoformatPlugin` 中缺失对 `==` 的格式化拦截。Live 下仅能看到原始的 `==高亮==` 字符，毫无高亮反馈。
    *   **Callout（样式引用 `> [!NOTE]`）**：
        *   Things CSS 对 `blockquote` 进行了高级 Callout 定制。然而在 Live 模式下，直接输入 `> [!NOTE]` 后，由于缺失了节点转换逻辑，在 Slate 节点中仅仅是一个包含 `[!NOTE]` 字符串的段落，与普通引用无异，无法自动展开折叠或显示专属 Icon。
*   **评审意见**：
    *   **【建议】[markdown.ts:L39-43](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L39-L43)**：需要实现或桥接 Slate 的 Obsidian 解析适配器（在 `MarkdownPlugin` 的 `remarkPlugins` 中包含 `remarkObsidianThings` 的 Slate 适配层），确保 `[[link]]`、`#tag` 和 `==highlight==` 可以正常转换为富文本树，否则 Live 模式对于 Obsidian 重度用户的体验严重打折。

---

### 总体结论：**修订后可发布**

虽然 Things 的层级类名已经 100% 优雅地接上，GFM 表格渲染也已打通，但是 **`renderCodeElement` 中吞掉 `props.children` 的做法构成了致命的崩溃隐患（阻塞项 3）**，并且 **任务列表复选框缺失（阻塞项 2）** 破坏了核心的 Live 体验。建议将这两个阻塞项修复，并补齐缺少的图表引擎后，再行合并发布。
