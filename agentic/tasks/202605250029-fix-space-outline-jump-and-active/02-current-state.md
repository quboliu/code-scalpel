# 现状分析

## 任务信息

- Task ID: 202605250029-fix-space-outline-jump-and-active
- 日期: 2026-05-25

## 关键代码定位

### 1. SpaceShell 调用 SpaceOutline 的方式（bug 核心）

文件：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx:365-374`

```tsx
const outlineContent =
    fileKind === 'markdown' && fileState.contentData
        ? (
            <SpaceOutline
                content={fileState.contentData.content}
                headingPrefix={selectedPath}
                onJump={() => undefined}   // ← 写死的 noop，点击不跳转
            />
        )
        : <p>当前内容无可生成大纲内容</p>
```

观察：
- 没有传 `activeHeadingId` 参数 → outline 没有"当前位置"高亮
- `onJump={() => undefined}` 是空操作 → 所有点击 dead
- 没有任何 scroll listener / IntersectionObserver 注册 → 滚动联动无源可依

### 2. SpaceOutline 自身实现是健全的

文件：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/outline/space-outline.tsx`

```tsx
const headings = useMemo<SpaceOutlineHeading[]>(
    () => buildMarkdownOutline(content, headingPrefix), [content, headingPrefix])

// 按钮 onClick 是 onJump(item.id) —— 实现是对的，问题在调用方传了 noop
<button onClick={() => onJump(item.id)} ...>
```

`buildMarkdownOutline` 实际就是 `extractMarkdownHeadings(content, prefix)`，复用统一算法。
**这个文件本身不需要改**。

### 3. id 算法与 prefix 拼接

文件：`web/app/src/components/doc-collection/markdown-headings.ts:54-58`

```ts
export function createHeadingId(text: string, counts: HeadingCounts, prefix = ''): string {
    const base = `${prefix}${slugifyHeading(text)}`
    ...
}
```

注意：**prefix 不被 slugify**，按原样字符串拼接到 slug 前。
当前 SpaceShell 传的 `headingPrefix=selectedPath`，例如
`samples/markdown/gin-deep-profile.md`，所以 outline 算出的 id 形如：
`samples/markdown/gin-deep-profile.mdgin-web-framework-深度画像分析报告`。

含 `/` 和 `.`，对 `getElementById` 合法但对 CSS 选择器非法。

### 4. Read 模式的 MarkdownView 调用

文件：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx:178-184`

```tsx
<MarkdownView
    markdown={content}
    theme="things"
    headingAnchors           // ← anchor 开启了
    // 但是没有传 headingIdPrefix={selectedPath} ← bug
    className="things-fullwidth prose py-1"
    bodyStyle={EDITOR_PAD_X_STYLE}
/>
```

即 Read 模式 DOM 里的 id 是不带 prefix 的纯 slug，与 outline 算的带 prefix id 不匹配。

### 5. Split 模式的 MarkdownView 调用

文件：同上 259-264 行

```tsx
<MarkdownView
    markdown={draft}
    theme="things"
    className="things-fullwidth prose py-1"
    // ← headingAnchors 没开，headingIdPrefix 没传
    bodyStyle={EDITOR_PAD_X_STYLE}
/>
```

Split 模式的 anchor 根本没生成。

### 6. Live 模式的 Plate components

文件：`web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown-components.tsx:77-82`

```ts
h1: withProps(PlateElement, { as: 'h1' }),
h2: withProps(PlateElement, { as: 'h2' }),
...
```

`withProps` 只能注入静态 props，没法拿到 element.children 里的 text 做 slugify。
Live 模式渲染出的 h1-h6 没有 id 属性。

### 7. Profile Card 已有跑通的同款实现（参考）

文件：`web/app/src/app/(dashboard)/codesets/[id]/page.tsx:121-218`

`ProfileCardReader` 函数里：

- `const headings = useMemo(() => extractMarkdownHeadings(markdown, PROFILE_HEADING_PREFIX), [markdown])`
- `const [activeId, setActiveId] = useState('')`
- `scrollContainerRef.current.scrollTo({...})` 实现跳转
- onScroll + requestAnimationFrame 节流 + getBoundingClientRect 比较
  实现 active 跟踪
- MarkdownView 同时传 `headingAnchors headingIdPrefix={PROFILE_HEADING_PREFIX}`

**修复设计直接参考此实现，避免重新发明轮子**。

## 一手 puppeteer 复现证据

### 复现脚本

`/tmp/repro-outline.mjs` + `/tmp/repro-outline-modes.mjs`（一次性脚本，不入库）

### 证据 1：Live 模式 14 个 h1-h6 的 id 全部为 null

来源：`/tmp/repro-outline-modes.json`，liveSnap.headings 共 14 项，每项 `id: null`。
例：

```json
{ "tag": "H1", "id": null, "text": "Gin Web Framework 深度画像分析报告" },
{ "tag": "H2", "id": null, "text": "1. 项目一句话定位和适用场景" },
...
```

### 证据 2：点击 outline 末尾条目，scrollTop 从 0 → 0 没变化

来源：`/tmp/repro-outline.json`：

```json
"clickResult": {
    "ok": true,
    "clickedText": "7. 可继续深挖的问题清单",
    "scrollBefore": 0,
    "scrollAfter": 0,
    "scrollChanged": false
}
```

直接证明 `onJump={() => undefined}` 让点击成为 noop。

### 证据 3：Read 模式有 id 但不带 prefix

来源：`/tmp/repro-outline-modes.json` readSnap.headings：

```json
{ "tag": "H1", "id": "gin-web-framework-深度画像分析报告", ... },
{ "tag": "H2", "id": "1-项目一句话定位和适用场景", ... },
```

而 outline 期望的 id（含 prefix selectedPath）必然不止这串，所以即使 Read 模式
下 `onJump` 修好了用 `getElementById(outlineId)` 也会拿到 null。

### 证据 4：Split 模式与 Read 模式相同（有 id 不带 prefix）

splitSnap.headings 完全等同于 readSnap.headings —— 但翻代码会发现 Split
**根本没传 `headingAnchors`**，按理应该没 id。证据中却有 id，说明 Split
切换时复用了上一次 mount 的 MarkdownView 状态/key —— 实际再次切换文件后
会丢失。设计时按"Split 必须显式开 headingAnchors"处理。

### 证据 5：scroll container 在 Live 是 things-markdown DIV

来源：`/tmp/repro-outline.json` outlineDom.scrollers：

```json
{ "cls": "things-markdown things-fullwidth ... overflow-auto", "scrollHeight": 7142, "clientHeight": 672 }
```

即 MarkdownLiveBody 第一层 div（`MarkdownEditor.tsx:138`）。

Read/Split 模式则是 `relative h-full overflow-auto bg-background`（同文件 176 / 256 行附近）。
SpaceShell 需要拿到这个 scroll container 的 ref 才能 scrollTo。

## 已知问题汇总

| 编号 | 描述 | 影响 |
|---|---|---|
| Bug A | `SpaceShell.tsx:371` `onJump` 是 noop | 所有模式点击不跳转 |
| Bug B | Live 模式 Plate h1-h6 没注入 id | Live 模式 getElementById 必 null |
| Bug C | Read 模式 MarkdownView 未传 `headingIdPrefix` | Read 模式 id 缺前缀，与 outline 不匹配 |
| Bug D | Split 模式 MarkdownView 未传 `headingAnchors` + `headingIdPrefix` | Split 模式 anchor 不稳定 |
| Bug E | SpaceShell 无 scroll listener / activeHeadingId 状态 | 滚动联动高亮缺失 |
| Bug F | SpaceShell 无法获取 MarkdownEditor 内的 scroll container ref | scrollTo 没目标 |

修复必须一次性解决 A-F 全部，单修任何一个仍然残废。
