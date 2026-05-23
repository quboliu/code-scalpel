对 Round 4 的实施情况，基于当前工作区及 `node_modules` 源码进行了**只读终评**。

以下是针对评审 6 题的逐条评审意见：

---

### 1. markdown-components.tsx 是否严格符合 v2 第 3.1 节骨架
* **【建议】** 
* **证据路径**：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown-components.tsx#L67-L100`
* **评审结论**：**完全符合**。
  * `MARKDOWN_COMPONENTS` 中注册的 **element key** 包含：`p` (L69), `h1`~`h6` (L70-75), `blockquote` (L76), `hr` (L77), `a` (L78), `table` (L79), `tr` (L80), `td` (L81), `th` (L82), `ul` (L83), `ol` (L84), `li` (L85), `code_block` (L88), `code_line` (L89)。全部齐全。
  * 注册的 **mark key** 包含：`bold` (L92), `italic` (L93), `code` (L94), `underline` (L95), `strikethrough` (L96), `subscript` (L97), `superscript` (L98)。全部齐全。
  * 与 v2 收口稿的组件结构完全一致，没有缺失。

---

### 2. CodeBlockElement 的 hidden children 保护是否到位
* **【建议】**
* **证据路径**：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown-components.tsx#L41-L56`
* **评审结论**：**保护到位**。
  * 在图表分流分支 `if (lang && GRAPH_ENGINES[lang])` 中，第 53 行显式保留了隐藏的 `props.children`：
    ```tsx
    <span style={{ display: 'none' }}>{props.children}</span>
    ```
  * 这确保了 Slate 的虚拟树可以在 DOM 中找到对应的节点映射，避免在光标移入图表渲染块时抛出 `Cannot find a DOM node for Slate node` 并导致编辑器崩溃。

---

### 3. MarkdownEditor.tsx 是否正确 wire components
* **【建议】**
* **证据路径**：
  * **配置**：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx#L77-L81`
  * **渲染**：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx#L94-L106`
* **评审结论**：**连线正确，旁路已彻底移除**。
  * 在 `MarkdownLiveBody` 组件的 `usePlateEditor` 中，已正确传入了 `components: MARKDOWN_COMPONENTS` (L79)。
  * 原先在 `<Plate>` 上注册的 `renderElement` 旁路函数（如 `renderCodeElement`）已完全被移除，渲染直接由 Plate 底层通过 `components` 映射接管。

---

### 4. 本地 withProps 实现是否安全
* **【阻塞】**
* **证据路径**：
  * **本地实现**：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown-components.tsx#L6-L8`
  * **依赖定义**：`web/app/node_modules/@udecode/plate-core/dist/react/index.mjs#L2835` (PlateElement 签名)
  * **依赖定义**：`web/app/node_modules/@udecode/plate-core/dist/react/index.mjs#L2866` (PlateLeaf 签名)
* **评审结论**：**不安全，会丢失 ref 导致控制台警告和 Slate 选择功能隐患**。
  * **问题分析**：
    1. 本地的 `withProps` 实现为：`return (childrenProps: any) => <Component {...childrenProps} {...props} />`。它是一个普通函数，**没有使用 `React.forwardRef` 包装**。
    2. Plate 内部的 `PlateElement` (L2835) 和 `PlateLeaf` (L2866) 都是由 `React.forwardRef` 包装的，它们强烈依赖父组件向下传递 `ref`。
    3. 当 Slate 渲染包装后的组件时（例如 `h1`），React 会尝试给包装组件传递 `ref`。由于包装组件是不支持 `ref` 的普通函数，React 18 会在浏览器控制台中**疯狂报错/输出警告**：`Warning: Function components cannot be given refs. Attempts to access this ref will fail. Did you mean to use React.forwardRef()?`
    4. 并且，这也导致 `PlateElement` 内部通过 `useNodeAttributes(props, ref)` 拿到的 `ref` 为 `undefined`。虽然 Slate 会利用 `props.attributes.ref` 做第二层兜底，但在 Slate.js 复杂的选区、光标和拖拽计算中，丢失 DOM `ref` 的层级传递极易引发难以排查的边界输入 Bug。
  * **修复方案**：
    应该引入 React 并使用 `React.forwardRef` 重写本地的 `withProps`：
    ```tsx
    import React from 'react'

    function withProps<TProps extends Record<string, unknown>>(Component: any, props: TProps) {
        return React.forwardRef((childrenProps: any, ref: any) => (
            <Component ref={ref} {...childrenProps} {...props} />
        ))
    }
    ```

---

### 5. 测试断言是否真覆盖症状级
* **【建议】**
* **证据路径**：
  * **测试源码**：`web/app/src/__tests__/space/markdown-live-render.test.tsx#L7-L39`
  * **验收标准**：`docs/change/202605221327-space-module-redesign/_live-preview-round4-proposal-v2.md#L194`
* **评审结论**：**部分覆盖，尚未完全契合 v2 验收标准第 2 条**。
  * **分析**：
    1. v2 验收标准第 2 条要求验证 13 个真标签：`<h1> <h2> <strong> <em> <code> <del> <pre> <table> <tr> <td> <ul> <li> <blockquote>`。
    2. 目前的测试用例中只断言了 7 个标签：`h1`, `strong`, `code`, `del`, `table`, `blockquote`, `li`。
    3. 剩下的 6 个标签：`h2`, `em`, `pre`, `tr`, `td`, `ul` **完全没有在测试中断言**。
    4. 测试的 Mock Markdown 字符串中甚至**没有包含**二级标题 `##`、斜体 `*斜体*` 或代码块 ` ``` ` 语法，因此根本无法在渲染产物中生成 `h2`, `em` 或 `pre`。
  * **修改建议**：
    应该丰富 `markdown-live-render.test.tsx` 中的 Mock Markdown 字符串，将 13 种语法全部写齐，并在 `waitFor` 块内为这 13 个标签全部补上 `toBeTruthy()` 断言，真正做到症状级全覆盖。

---

### 6. 是否有遗漏的元素 / mark key 让某种 markdown 元素塌陷到 div
* **【建议】**
* **证据路径**：
  * **编辑器插件集**：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L19-L38`
  * **对应关系**：`web/app/node_modules/@udecode/plate-list/dist/react/index.mjs#L870-L910` (List 插件 Key 注册)
  * **对应关系**：`web/app/node_modules/@udecode/plate-code-block/dist/react/index.mjs#L392-L400` (CodeBlock 插件 Key 注册)
* **评审结论**：**无关键渲染遗漏，符合设计预期**。
  * `MARKDOWN_EDITOR_PLUGINS` 中注册的所有带渲染行为的插件，其在 Plate 内部注册的 Key 均与 `MARKDOWN_COMPONENTS` 形成了完全覆盖：
    * `BasicMarksPlugin` 中的 `bold`, `italic`, `code`, `underline`, `strikethrough`, `subscript`, `superscript` 已全部配齐。
    * `BasicElementsPlugin` 中的 `p`, `blockquote`, `code_block`, `code_line`, `h1`~`h6` 已全部配齐。
    * `TablePlugin` 系列的 `table`, `tr`, `td`, `th` 已全部配齐。
    * `ListPlugin` 系列的 `ul`, `ol`, `li` 已全部配齐。
  * **特意保留为 fallback (div / span) 的 Key**：
    * `lic` (List Item Content)：在 `@udecode/plate-list` 中注册为 `key: "lic"`。没有在 `MARKDOWN_COMPONENTS` 中显式指定，因此在 Live 预览中会保持默认的 `div`。Things CSS 没有针对 `lic` 的特有规则，此项 fallback 符合 v2 提案设计。
    * `code_syntax`：在 `@udecode/plate-code-block` 中注册。属于 Leaf 标记，会默认 fallback 到 `<span>`，Things CSS 依赖此 `span` 的 Prism 类名做代码高亮，此项符合设计。
  * 综上，没有会导致排版崩溃的遗漏元素 Key。

---

### 总体结论：
**R4 需修订后再 commit**。

**一句话理由**：`markdown-components.tsx` 中的本地 `withProps` 实现未通过 `React.forwardRef` 进行 ref 转发，这会导致 React 在浏览器中抛出大量 `ref` 丢失警告，并为 Slate-react 选区和交互留下潜在崩溃隐患，必须修复。同时建议补齐测试断言中缺失的 6 个 Things CSS 真语义标签。
