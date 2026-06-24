# 方案设计

## 文档信息

- Task ID: 202605250029-fix-space-outline-jump-and-active
- 需求标题: 修复 Space 大纲点击不跳转 + 滚动联动失效
- 日期: 2026-05-25
- 负责人: Claude（设计） / Codex（实施）

## 1. 设计目标

让 Space 模块大纲在 Live / Read / Split 三模式下都能：
点击条目 → 平滑滚动到对应标题；用户滚动 → 大纲条目跟随高亮。

复用 `ProfileCardReader`（`page.tsx:121-218`）已经跑通的同款逻辑。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | SpaceShell 统一持有 scrollRef + activeId state + onJump 函数，MarkdownEditor 把内部 scroll container 通过 ref forward 出去；Live 模式给 Plate 写自定义 h1-h6 component 注入 id | 单一数据流、与 ProfileCard 思路一致、Live/Read/Split 都覆盖 | Plate 自定义 element 需要小心透传 attributes | ✅ |
| B | 让 MarkdownEditor 内部各自实现 scroll + 高亮，通过 callback 把 activeId 报告给上层 | 局部封装 | 三套 editor 各写一份重复逻辑；事件总线复杂 | ❌ |
| C | 不动 Plate component，在 MarkdownLiveBody mount 后用 useEffect 遍历 DOM 给 h1-h6 注入 id | 改动小 | 内容变化时需要 MutationObserver 重新注入，与 Plate 自身渲染节奏竞争，脆 | ❌ |

采用方案 A。

## 3. 最终方案

### 3.1 架构

```text
SpaceShell
├── 持有 scrollContainerRef: RefObject<HTMLDivElement>
├── 持有 activeHeadingId: string
├── 解析 headings = extractMarkdownHeadings(content, selectedPath)
├── useEffect: 注册 onScroll listener 到 scrollContainerRef.current，
│              rAF 节流，更新 activeHeadingId
├── handleJump(id) = scrollContainerRef.current?.scrollTo({
│              top: target.getBoundingClientRect().top
│                   - container.getBoundingClientRect().top
│                   + container.scrollTop - 16,
│              behavior: 'smooth' })
└── 把 scrollContainerRef / onJump / activeHeadingId 串到 MarkdownEditor / SpaceOutline

MarkdownEditor
├── forwardRef 把内部 scroll container 暴露出去
├── Live: 自定义 H1-H6 component 透传 attributes + 注入 id
│         基于 element.children 抽 text → slugify → prefix
├── Read: MarkdownView 加 headingIdPrefix={path}
└── Split: MarkdownView 加 headingAnchors + headingIdPrefix={path}
```

### 3.2 关键点

**统一 prefix**：所有地方都用 `selectedPath` 作为 prefix。outline 算的 id 与
DOM 上的 id 必然一致。

**Plate Live 模式 id 注入**（关键改动）：

新增 `_lib/markdown-components.tsx` 中的辅助函数 + 把 h1-h6 改成
自定义 component：

```tsx
import { PlateElement, type PlateElementProps } from '@udecode/plate-core/react'
import { useSpaceHeadingPrefix } from '../_components/editors/heading-prefix-context'
import { slugifyHeading, normalizeHeadingText } from '@/components/doc-collection/markdown-headings'

function extractElementText(element: any): string {
    // Slate element.children 是 [{ text }, { text }, ...] 或嵌套 element
    const collect = (node: any): string => {
        if (typeof node?.text === 'string') return node.text
        if (Array.isArray(node?.children)) return node.children.map(collect).join('')
        return ''
    }
    return collect(element)
}

function makeHeadingComponent(tag: 'h1'|'h2'|'h3'|'h4'|'h5'|'h6') {
    return function HeadingElement(props: PlateElementProps) {
        const prefix = useSpaceHeadingPrefix()
        const text = extractElementText(props.element)
        const slug = slugifyHeading(text)
        const id = `${prefix}${slug}`
        // 注意：Plate v48 PlateElement 透传 attributes 给底层 DOM；
        // 直接传 id 到 PlateElement 会被透传到 as=tag 的元素上
        return <PlateElement {...props} as={tag} id={id} />
    }
}

export const MARKDOWN_COMPONENTS = {
    ...
    h1: makeHeadingComponent('h1'),
    h2: makeHeadingComponent('h2'),
    h3: makeHeadingComponent('h3'),
    h4: makeHeadingComponent('h4'),
    h5: makeHeadingComponent('h5'),
    h6: makeHeadingComponent('h6'),
}
```

**Plate 同名 heading 去重问题**：`createHeadingId` 在 outline 端有 counts 计数，
DOM 端如果只用 `slugifyHeading` 不计数会与 outline 算的不一致（重复标题时
outline 算 `xxx-1`、`xxx-2`，DOM 都是 `xxx`）。

解决：在 useMemo 里基于当前 markdown source（从 valueToMarkdown(editor) 或更
轻量地遍历整个 Plate value）一次性预算出所有 heading id 的映射，
component render 时按 element 在 value 中的 index 查表。

更稳妥的折衷：让 SpaceShell **不再用 selectedPath 这种含 `/` 的字符串**作
prefix。改用纯字母数字 prefix（如 `space-h-`），prefix 不影响 dedupe 逻辑。
重复标题 dedupe 仍由 `createHeadingId` 的 counts 处理。

但 dedupe 仍要求 outline 和 DOM 遍历顺序一致 —— outline 用 markdown 行序，
DOM 用 Plate value 顺序，应该一致。Plate 自定义 component 里调用一个共享的
`useHeadingIdMap(value)` hook，按 Plate 整棵 tree 顺序预算 id。

**simpler 决策**：先采用 prefix 改为短串（如固定 `space-h-`），dedupe 通过
共享 markdown source 在 Plate 自定义 element 里用 useMemo 算 idMap。

**Read/Split 模式**：直接给 MarkdownView 传 `headingAnchors` +
`headingIdPrefix=SPACE_HEADING_PREFIX`，prefix 与 outline 端一致即可。

**scroll container ref 暴露**：MarkdownEditor 改为 forwardRef，对外 expose
`{ scrollContainer: HTMLDivElement | null }`。SpaceShell 用 `useRef<{...}>(null)`
持有句柄，scroll listener 通过 `ref.current?.scrollContainer` 取到。

**scroll listener 实现**：参考 page.tsx 137-200 行，rAF 节流，
getBoundingClientRect 比对，setActiveId only on change。

### 3.3 选择理由

- 与 ProfileCardReader 同款实现，已经在线上跑了数月，行为可预期
- 单数据流（SpaceShell 唯一持有 ref + state），不重复实现 3 套
- Plate 自定义 element 一次到位，避免 useEffect-then-mutate-DOM 的脆弱方案

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `_components/outline/space-outline.tsx` | **不改**，签名已支持 activeHeadingId + onJump |
| 代码 | `_components/SpaceShell.tsx` | 持有 scrollRef + activeId + onJump，注册 scroll listener，把 ref 传给 MarkdownEditor，把 onJump/activeId 传给 SpaceOutline |
| 代码 | `_components/editors/MarkdownEditor.tsx` | forwardRef + useImperativeHandle 暴露 scrollContainer；Read 模式 MarkdownView 加 `headingIdPrefix`；Split 模式 MarkdownView 加 `headingAnchors + headingIdPrefix` |
| 代码 | `_lib/markdown-components.tsx` | h1-h6 改为自定义 component，从 element.children 抽 text，按共享 idMap 注入 id |
| 代码 | `_components/editors/SpaceEditorHost.tsx`（若中间还有一层） | 透传 ref 与 prefix |
| 常量 | 新建或在 SpaceShell 内定义 `SPACE_HEADING_PREFIX = 'space-h-'` | 让 outline 端与渲染端共用同一短串，避免 selectedPath 含 `/` `.` 问题 |
| 测试 | 不强制新增；现有 `__tests__/components/markdown-headings.test.ts` 不应回归 | |

不动 SpaceOutline 本身、不动 markdown-headings.ts、不动 MarkdownView。

## 5. 接口 / 数据结构 / 配置变更

无外部接口、无 schema、无配置变更。仅前端组件内部 props/ref 调整。

## 6. 兼容性影响

- 唯一已知的 anchor 外部使用方是 ProfileCard（用自己的 `PROFILE_HEADING_PREFIX`），
  互不影响
- localStorage / sessionStorage 不动
- URL hash 不动（当前 outline 跳转走的是 scrollTo，不写 hash）

## 7. 回滚方案

回滚为 git revert 本次 commit。无 schema 变更、无 daemon 重启需求。
回滚后症状仍是修复前的 noop，不引入新问题。

## 8. 验证方案

参考 `04-verification.md`，要求覆盖：

1. 构建：`cd web/app && npm run build`
2. 单测：`cd web/app && npm run test`
3. 症状级（puppeteer）：复用 `/tmp/repro-outline.mjs` + `/tmp/repro-outline-modes.mjs`
   - VC1-3: 三模式下点击 outline 后 scrollTop 变化（before ≠ after）
   - VC4: 滚动后 outline 高亮 button 的 className 包含 `bg-primary/10`
4. 视觉：在 Live 模式下手动 scroll，截图大纲高亮迁移
