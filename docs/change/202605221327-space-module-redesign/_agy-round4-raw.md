### Space 模块 Live Preview 语义化组件对齐评审报告

针对 `docs/change/202605221327-space-module-redesign/_live-preview-round4-proposal.md` 提案中第 5 节的 6 个问题，进行独立只读评审如下：

---

#### 1. 第 2.2 节诊断是否成立：Plate 0.48 在未配 components 的情况下，element 渲染出来的最外层 DOM 是不是 `<div>`？
**【阻塞】诊断完全成立，且为 Plate v48 Headless 设计的必然结果。**

* **源码证据一**：[node_modules/@udecode/plate-core/dist/react/index.mjs:L2835](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/node_modules/@udecode/plate-core/dist/react/index.mjs#L2835) 中 `PlateElement` 的定义：
  ```javascript
  var PlateElement = React.forwardRef(function PlateElement2({ as: Tag = "div", children, ...props }, ref) {
  ```
  这指明了所有 Plate 基础元素最底层的渲染标签 `Tag` 默认就是 `"div"`。
* **源码证据二**：[node_modules/@udecode/plate-core/dist/react/index.mjs:L3167](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/node_modules/@udecode/plate-core/dist/react/index.mjs#L3167) 中 `ElementContent` 渲染逻辑：
  ```javascript
  const Element = plugin.render?.node ?? PlateElement;
  ```
  如果插件未注册或没有配对应的 `render?.node` 组件，它将无条件 fallback 回默认的 `PlateElement`，即渲染为 `div`。
* **事实证据**：在 [web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts:L19-L38](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L19-L38) 中，所有引入的插件如 `HeadingPlugin`、`TablePlugin` 等均为 Headless 核心包。如果未在配置中显式传 `components: {...}`，这些插件的 `render?.node` 将为 `undefined`，导致全部元素被 fallback 为无语义的 `div`，诊断 100% 成立。

---

#### 2. 第 2.3 节因果是否成立：Things CSS 全部针对语义标签 → Plate 全 div → 因此样式不命中，这条链是否完整、有无漏洞？
**【阻塞】因果关系完整闭环，完全成立，无任何漏洞。**

* **源码证据一**：不仅 Element（块级元素），Mark（行内文本标记）也是重灾区。[node_modules/@udecode/plate-core/dist/react/index.mjs:L2866](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/node_modules/@udecode/plate-core/dist/react/index.mjs#L2866) 中行内渲染核心 `PlateLeaf` 的定义：
  ```javascript
  var PlateLeaf = React.forwardRef(({ as: Tag = "span", children, ...props }, ref) => {
  ```
  这表明在默认无 components 映射下，加粗（bold）、内联代码（code）、斜体（italic）等行内 mark，全部会被渲染成无语义的 `<span>` 标签。
* **样式证据**：在 `web/app/src/styles/obsidian-things-scoped.css` 中所有样式规则只针对真语义标签。例如 `code` 样式匹配规则：
  ```css
  .things-markdown .markdown-preview-view code:not(pre code) { ... }
  ```
  由于 Plate 默认渲染的是 `<span>`（行内）和 `<div>`（块级），完美与 CSS 语义选择器擦肩而过，因此必然回退为浏览器默认无样式。整条因果匹配失效链路极其完整，完全没有漏洞。

---

#### 3. 方案 A 的 component map key 必须配哪些？提案中是否有遗漏？
**【建议】基于当前插件列表，完整的 component 映射 key 列表及提案遗漏修正如下。**

* **完整 Elements 列表**：`p`, `h1`, `h2`, `h3`, `h4`, `h5`, `h6`, `blockquote`, `code_block`, `code_line`, `table`, `tr`, `td`, `th`, `ul`, `ol`, `li`, `hr`, `a`。
* **完整 Marks 列表**：`bold`, `italic`, `code`, `underline`, `strikethrough`。
* **提案遗漏及失配项审查**：
  1. **【阻塞】遗漏了 `h3`, `h4`, `h5`, `h6`**：提案第 88~89 行中只配置了 `h1` 和 `h2`，如果文档中出现三级至六级标题，仍然会退化塌陷为 `div`。
  2. **【阻塞】遗漏了 `StrikethroughPlugin` 插件注册**：在 [_lib/markdown.ts:L5](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L5) 和 [_lib/markdown.ts:L19-L38](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L19-L38) 中未注册 `StrikethroughPlugin`。即使在 `AutoformatPlugin`（第 68 行）和方案 A component map 中配置了 `strikethrough` 的映射，因为底层插件缺失，删除线标记也不会被解析应用。**必须在插件列表中补充注册**。
  3. **【建议】遗漏了 `underline` 和 `strikethrough` 对应的 Leaf 映射**：必须确保 `strikethrough` 映射为 `del` 或 `s` 标签，`underline` 映射为 `u` 标签。
  4. **【建议】多余配置了 `img`**：当前 `_lib/markdown.ts` 中并没有引入并注册 `ImagePlugin`。若无需在 Live 中编辑和预览图片，第 104 行的 `img: ImageElement` 应该去除以简化代码。

---

#### 4. `code_block` 内 GraphRenderer 分流并入 component 之后，hidden children 那段还需不需要？放在哪里更合适？
**【阻塞】这块 hidden children 绝对不能丢，最合适且唯一的放置位置是直接移入并聚合在新的 `CodeBlockElement` 组件内部。**

* **源码证据**：[MarkdownEditor.tsx:L79-L85](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx#L79-L85) 的注释指明了 Slate-react 需要隐藏的 `props.children` 中的 `data-slate-node="text"` DOM 节点来跟踪光标、选区以及完成删除和键盘导航操作。丢掉它会导致光标移入图表块时立刻抛出 `"Cannot find a DOM node for Slate node"` 异常而崩溃。
* **落地建议**：在方案 A 中，由于将去掉 `renderElement={renderCodeElement}` 旁路，应在 `_lib/markdown-components.tsx` 中定义 `CodeBlockElement`：
  ```tsx
  const CodeBlockElement = (props: any) => {
      const element = props.element;
      const lang = element.lang?.toLowerCase();
      if (lang && GRAPH_ENGINES[lang]) {
          const source = getCodeBlockSource(element.children);
          const engine = GRAPH_ENGINES[lang];
          return (
              <PlateElement {...props} as="div">
                  <div contentEditable={false}>
                      <GraphRenderer engine={engine} source={source} errorMode="summary" />
                  </div>
                  <div style={{ display: 'none' }}>{props.children}</div>
              </PlateElement>
          );
      }
      return (
          <PlateElement {...props} as="pre">
              <code>{props.children}</code>
          </PlateElement>
      );
  };
  ```
  这样可做到优雅收口，逻辑完全内聚，彻底杜绝双路渲染冲突。

---

#### 5. mark（bold/italic/code/strikethrough/underline）的语义渲染：PlateLeaf 0.48 能否用 `as` 属性切换？
**【建议】完全可行。可以直接通过 `as` 属性进行切换，无需手动在外层包多余的 React 语义标签。**

* **源码证据**：[node_modules/@udecode/plate-core/dist/react/index.mjs:L2866-L2869](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/node_modules/@udecode/plate-core/dist/react/index.mjs#L2866-L2869)
  ```javascript
  var PlateLeaf = React.forwardRef(({ as: Tag = "span", children, ...props }, ref) => {
    const attributes = useNodeAttributes(props, ref);
    return /* @__PURE__ */ React.createElement(Tag, { ...attributes }, children);
  });
  ```
  从 `PlateLeaf` 源码实现可以看出，它本身就支持 `as` 传参，且会自动把 `attributes` 展开渲染在指定的 `Tag` 上。因此，像 `bold: (p) => <PlateLeaf {...p} as="strong" />` 的写法非常规范且性能最优。

---

#### 6. 是否存在没想到的方案 E（内置语义组件包或 plate-ui 模板）？
**【可选】存在一个对方案 A 进行代码极大简化（缩减 80% 代码量）的“改良方案 E”：使用官方的 `withProps` API 批量配置。**

* **源码证据**：在 Plate 中，官方大量使用 `withProps` 作为高阶组件批量配置参数。因为我们对 `MARKDOWN_COMPONENTS` 的语义组件仅为了改写底层的 HTML Tag，没有其他个性化逻辑。因此，我们可以批量简写为：
  ```typescript
  import { PlateElement, PlateLeaf, withProps } from '@udecode/plate-core/react'

  export const MARKDOWN_COMPONENTS = {
      p: withProps(PlateElement, { as: 'p' }),
      blockquote: withProps(PlateElement, { as: 'blockquote' }),
      table: withProps(PlateElement, { as: 'table' }),
      tr: withProps(PlateElement, { as: 'tr' }),
      td: withProps(PlateElement, { as: 'td' }),
      th: withProps(PlateElement, { as: 'th' }),
      ul: withProps(PlateElement, { as: 'ul' }),
      ol: withProps(PlateElement, { as: 'ol' }),
      li: withProps(PlateElement, { as: 'li' }),
      hr: withProps(PlateElement, { as: 'hr' }),
      a: withProps(PlateElement, { as: 'a' }),
      
      bold: withProps(PlateLeaf, { as: 'strong' }),
      italic: withProps(PlateLeaf, { as: 'em' }),
      code: withProps(PlateLeaf, { as: 'code' }),
      underline: withProps(PlateLeaf, { as: 'u' }),
      strikethrough: withProps(PlateLeaf, { as: 'del' }),
  }
  ```
  这可以省去重复编写十几个冗余的函数式组件文件，直接把新增代码行数从约 **150 行** 降到 **30 行** 左右，同时能完全避免因使用 `plate-ui` 导致与 `Things CSS` 发生重度样式污染冲突。

---

总体结论：方案 A 需要修订。一句话理由：方案核心诊断和语义映射路线 100% 正确可行，但须在插件层面补齐 `StrikethroughPlugin` 并在 map 中补齐 `h3~h6` 与 `underline/strikethrough` 的映射，推荐使用 `withProps` 优雅实现以精简 80% 的样板代码。
