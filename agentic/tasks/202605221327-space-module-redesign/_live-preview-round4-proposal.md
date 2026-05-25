# Live 模式 Things 主题对齐 —— 三方讨论提案 v1

文档发起：claude（worktree 主代理）
日期：2026-05-23
本轮目标：彻底解决 Live 模式视觉退化为纯文本流，对齐阅读模式 Things 主题；改完之后 Live 与 Read 视觉一致，仅交互能力不同（Live 可编辑 / Read 只读）。

---

## 1. 用户级现象（事实）

两张截图（`~/WorkSpace/DataVolume/pics/PixPin_2026-05-23_19-30-33.png` Live / `PixPin_2026-05-23_19-31-00.png` Read）对比：

- Read 模式：大字号粗体一级/二级标题（带横线）、`Gin` 内联代码红底高亮、表格有边框/列宽/底纹、`核心包` 等彩色高亮 token。完整 Things 排版。
- Live 模式：无标题层级、无字号差异、无表格、无内联 code、无任何彩色。整个文档塌成一条纯文本流，仅 `1.` `2.` 数字序号可见。

结论：上一轮加 `things-markdown theme-light fancy-code fancy-highlight heading-underline-color` 等 wrapper class 没有起到任何视觉效果。

---

## 2. 根因诊断（证据链）

### 2.1 Things CSS 全部是语义标签选择器

`web/app/src/styles/obsidian-things-scoped.css`（2187 行）所有规则均形如：

```css
.things-markdown .markdown-preview-view h2 { ... }
.things-markdown.h1-underline h1 { ... }
.things-markdown .markdown-preview-view blockquote { ... }
.things-markdown .markdown-preview-view code:not(pre code) { ... }
.things-markdown .markdown-preview-view pre { ... }
```

直接命中 `h1 / h2 / h3 / table / td / th / blockquote / pre / code / ul / li / img / a` 等真语义标签；**没有任何一条规则**针对 `div[data-slate-type=...]` 或 `[data-slate-node="element"]`。

### 2.2 Plate 0.48 默认渲染是 `<div>`，不是语义标签

`MarkdownEditor.tsx` 和 `_lib/markdown.ts` 里 `usePlateEditor` 和 `Plate` 组件均**未传 `components: {...}`**。

Plate 0.48 的行为：未配置 `components` 时，每个 element 都走默认 `PlateElement`，它产出的 DOM 是：

```html
<div data-slate-node="element" data-slate-type="h1" data-slate-element="...">
    <span data-slate-node="text">标题内容</span>
</div>
```

无论 element 的 `type` 是 `h1 / p / table / blockquote`，最外层标签都是 `<div>`。

### 2.3 结论：CSS 选择器与 DOM 标签从来就没相遇

Things CSS 找 `h1 / table / blockquote`，Plate 给 `<div>`。即便外层包了 `things-markdown markdown-preview-view markdown-rendered` 三层 class，子节点也匹配不上规则；CSS 全部失效，回退浏览器默认无样式。

### 2.4 旁证（间接但加强）

- 上一轮验证 `04-verification.md` 第 59 行已经记下："当前页面返回为客户端 hydrate 期间加载态……未能在纯 SSR HTML 明文里观察到 `<table>`"。这本身就是信号：Plate 渲染出来的就不是 `<table>`。
- Read 模式走 `MarkdownView`（`react-markdown` + `remarkObsidianThings`），它的 renderer 是默认 react-markdown，产出真正的 `<h1>/<table>/...`，所以 Things CSS 一打一个准。

---

## 3. 候选方案

### 方案 A —— 给 Plate 接 Semantic Components（推荐）

为 Plate 编辑器配置 `components: {...}` 映射，把每种 element type 渲染成对应语义标签。

实现轮廓：

```ts
// _lib/markdown-components.tsx
import { PlateElement, PlateLeaf } from '@udecode/plate-core/react'

const HeadingElement = ({ children, ...props }) => {
    const level = props.element.type.replace('h', '')
    const Tag = `h${level}` as 'h1'
    return <PlateElement {...props} as={Tag}>{children}</PlateElement>
}

const ParagraphElement = (p) => <PlateElement {...p} as="p" />
const BlockquoteElement = (p) => <PlateElement {...p} as="blockquote" />
const TableElement = (p) => <PlateElement {...p} as="table" />
const TableRowElement = (p) => <PlateElement {...p} as="tr" />
const TableCellElement = (p) => <PlateElement {...p} as="td" />
const TableCellHeaderElement = (p) => <PlateElement {...p} as="th" />
// ...

export const MARKDOWN_COMPONENTS = {
    h1: HeadingElement,
    h2: HeadingElement,
    // ...
    p: ParagraphElement,
    blockquote: BlockquoteElement,
    table: TableElement,
    tr: TableRowElement,
    td: TableCellElement,
    th: TableCellHeaderElement,
    ul: ListElement,           // as="ul"
    ol: ListElement,           // as="ol"
    li: ListItemElement,       // as="li"
    code_block: CodeBlockElement,  // as="pre"（含 GraphRenderer 分流）
    code_line: CodeLineElement,    // as="span"（在 pre 内部）
    hr: HrElement,             // as="hr", void
    a: LinkElement,            // as="a"
    img: ImageElement,         // as="img", void
    // marks（PlateLeaf）
    bold: (p) => <PlateLeaf {...p} as="strong" />,
    italic: (p) => <PlateLeaf {...p} as="em" />,
    code: (p) => <PlateLeaf {...p} as="code" />,
    strikethrough: (p) => <PlateLeaf {...p} as="del" />,
    underline: (p) => <PlateLeaf {...p} as="u" />,
}
```

然后 `usePlateEditor({ plugins, value, override: { components: MARKDOWN_COMPONENTS } })`，Plate 即可吐出 `<h1>/<table>/<blockquote>/<strong>/...`，Things CSS 自动接上。

**优点**：

- Plate 原生路线，最小改动
- 真正的 WYSIWYG（光标在 `<h1>` 里直接看到 Things 一级标题样式）
- 复用 read 模式的全部 Things 风味，不复制 CSS
- 表格/代码块/列表等 Plate 已有插件全部生效

**风险**：

- 需要枚举所有 element type，遗漏一个就是一种元素退化到 div
- Slate 的 `void` 元素（hr/img）和 inline-void（行内）需要 `static` flag 配合
- code_block 内部的 code_line 渲染要协调好 GraphRenderer 分流（已有 `renderCodeElement` 雏形，需要并入 component map）
- 链接 / 图像 / strikethrough 这类元素若 plate-markdown 解析出的 element type 名跟我们组件 key 不一致，会失配 —— 必须以 `deserializeMd` 的实际产物为准来对照配置

**工作量估计**：1 个新文件 ~150 行 + `markdown.ts` 改 5 行 + `MarkdownEditor.tsx` 改 ~5 行。

### 方案 B —— Live 模式改为 Monaco + react-markdown 受控渲染

放弃 Plate WYSIWYG，Live 模式做成"输入区不可见的 Monaco（提供编辑能力） + 上面叠加可见的 MarkdownView（提供 Things 渲染）"，光标位置由 Monaco 维持，渲染由 MarkdownView 实时更新。

**优点**：

- 渲染与 Read 完全同款（共用 `MarkdownView` 一棵树），主题对齐 100%
- 没有元素类型枚举问题

**缺点**：

- 这不是 Obsidian 风格的 Live Preview；本质上是 Split 模式去掉分屏线
- 光标和点击区域要做"穿透"或"绑定"的 hack，体验差
- 选中、复制、IME 输入容易出 bug
- 偏离需求里 "Live = WYSIWYG 即时渲染" 的初衷

### 方案 C —— 换 Milkdown / TipTap

Milkdown 默认渲染到语义 HTML，TipTap 也是。**否决**：换编辑器是 P 级改动，本任务范围爆掉，三方都不应该现在动这个。

### 方案 D —— 给 Things CSS 加 `[data-slate-type="h1"]` 等并行选择器

复制 Things 的所有 `h1 → [data-slate-type="h1"]` 形式。**否决**：CSS 维护成本翻倍、`data-slate-type` 是 Slate 内部 API 可能变、做出的还是"看起来像但本质 div"的元素，无障碍语义全丢。

---

## 4. 推荐方案与边界

**推荐方案 A**。

边界约定（避免再次返工）：

1. 必须事先用 `deserializeMd` 在一份 fixture markdown 上跑一次，把 Slate 树打印出来，**以实际 element.type 为准**配置 components key，不靠脑补
2. 必须把所有 Plate 插件用到的 element type 全枚举：basic-elements、basic-marks、heading、block-quote、code-block、horizontal-rule、link、list、table。逐个核对到 component map
3. `renderCodeElement` 里的 GraphRenderer 分流逻辑必须搬进 `code_block` 的 component，**不再用 `renderElement` props 这条旁路**（避免和 component map 双路渲染冲突）
4. mark 必须用 `PlateLeaf` 而非 `PlateElement`，`as="strong"` 等语义化
5. 改完之后必须截图对比 Live vs Read，**Live 出现以下任一现象都不算修复完成**：
   - 表格仍然是纯文本流
   - 标题仍然没有 Things 字号差异
   - 内联 code 没有红底
   - 列表项没有 Things 圆点 / 序号样式
6. 完成后必须再写一份 markdown-roundtrip-and-render 测试：用 jsdom 渲染一个 Live 模式实例，断言 DOM 里出现 `<h1>` `<table>` `<blockquote>` `<strong>` `<code>` 等真标签

---

## 5. 问 agy 和 codex 的问题

请 agy 和 codex 各自独立回答以下 6 题，每条带 file:line 证据：

1. **第 2.2 节诊断是否成立**：Plate 0.48 在未配 components 的情况下，element 渲染出来的最外层 DOM 是不是 `<div>`？是否真的全是这样，还是某些 element type 有内置 fallback？
2. **第 2.3 节因果是否成立**：Things CSS 全部针对语义标签 → Plate 全 div → 因此样式不命中，这条链是否完整、有无漏洞？
3. **方案 A 的 component map key 必须配哪些**：以 `_lib/markdown.ts` 现在已注册的插件为底，列出**完整 element type 列表**（包括 inline / void / 容器嵌套关系），并指出我提案中遗漏的项
4. **`code_block` 内 GraphRenderer 分流并入 component 之后**，hidden children 那段（agy 阻塞 #1 修过的，保 Slate cursor）还需不需要？放在哪里更合适？
5. **mark（bold/italic/code/strikethrough/underline）的语义渲染**：plate-basic-marks 0.48 用 `PlateLeaf` 时是否真能用 `as="strong"` 来切换底层 tag？还是必须自己写 `<strong>{children}</strong>` 包裹？
6. **是否存在我没想到的方案 E**：比如直接用某个 Plate 官方现成的 markdown-components 包、或 plate-ui 模板里已经有的语义化 element 集

请勿宽泛建议（"加注释"、"美化代码"），每条必须可执行。

---

## 6. 落地节奏（不在本提案 scope 内，等三方收口）

待 agy + codex 反馈后：

1. 我把三方意见合并成 v2 提案
2. 用户拍板
3. 派 codex spark 实施
4. agy 终评 + 我 + 视觉对比截图 + golden 测试三重收口
5. 通过则 commit `fix(space): rework round 4 — live preview semantic components for things theme`
