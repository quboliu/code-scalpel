# 实施任务（续 4）：Space 四个编辑器主体

本轮**只**创建 4 个编辑器文件 + 改 1 个已有文件，**禁止再读 `03-design.md`**。prompt 自包含。

## 铁律

1. 不切分支、不碰 main、不 `git push`、**不 `git commit`**。
2. **不修改 `draw` 模块**、不修改 `MarkdownView`、不修改 `_hooks`/`_lib`/`_components/outline`/`_components/states`/`_components/sidebar`/`_components/workspace/SpaceTabs.tsx`/`_components/workspace/SpaceToolbar.tsx`。
3. 不要 grep/搜索代码库，直接按下文写。

## 要创建的文件（4 个）

全部位于 `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/`。

### 1. `MarkdownEditor.tsx` —— Markdown 三模式

入参：

```ts
interface Props {
    projectId: string
    path: string
    content: string                 // 当前源码
    draft: string                   // 草稿（双栏/Live 都改这个）
    setDraft: (next: string) => void
    mode: 'split' | 'live' | 'read'
    readOnly?: boolean
}
```

- 模式由父层 `SpaceToolbar` 切换，本组件根据 `mode` 渲染：
  - **split**：左 `<MonacoEditor language='markdown' value={draft} onChange={setDraft}>`（来自 `@monaco-editor/react`，记得 `dynamic({ ssr:false })`，方法参考下面的「Monaco 复用」）；右 `<MarkdownView markdown={draft} theme='things' className='prose ...' />`。两栏比例 1:1。
  - **live**：单栏 Plate 编辑器。用 `_lib/markdown.ts` 现成函数：
    ```ts
    import { createSpacePlateEditor, parseMarkdownToValue, valueToMarkdown, MARKDOWN_EDITOR_PLUGINS } from '../../_lib/markdown'
    ```
    流程：mount 时用 `createSpacePlateEditor()` 建 editor，初始 value = `parseMarkdownToValue(editor, content)`；`onChange({ value })` 用 `valueToMarkdown(editor, value)` 序列化回 markdown，防抖 800ms 后 `setDraft(md)`。**禁止**复用 `web/app/src/components/doc-collection/PlateEditor.tsx` 的 `valueToPlainText` 路径。
    Plate 容器：`<Plate editor={editor} onChange={...}> <PlateContent placeholder='开始编写...' className='plate-editor min-h-[480px] w-full px-6 py-4 outline-none' /> </Plate>`。
  - **read**：单栏 `<MarkdownView markdown={content} theme='things' headingAnchors />`，居中收窄（`max-w-3xl mx-auto`）。
- 顶部不加任何工具栏（模式切换由 `SpaceToolbar` 负责）。

#### Monaco 复用方式（不要改 draw）
直接用 `@monaco-editor/react` 的 `default` 导出，**别 import 自 draw**：
```ts
import dynamic from 'next/dynamic'
const MonacoEditor = dynamic(() => import('@monaco-editor/react').then(m => m.default), { ssr: false })
```
options：`{ fontSize: 13, minimap: { enabled: false }, scrollBeyondLastLine: false, wordWrap: 'on', tabSize: 2, automaticLayout: true }`。

### 2. `CsvEditor.tsx` —— CSV 双模式

入参：

```ts
interface Props {
    content: string
    draft: string
    setDraft: (next: string) => void
    mode: 'text' | 'grid'
    readOnly?: boolean
}
```

- 用 `_lib/csv.ts` 现成函数：`parseCsvContent / stringifyCsvContent / normalizeCsvInput / createEmptyCsv`。
- **text 模式**：Monaco（同上方式），`language='plaintext'`，绑定 draft。
- **grid 模式**：
  - 把 `draft` 解析为 `rows = parseCsvContent(draft)`。
  - 表头：第一行；正文：其余行。
  - 渲染轻量 `<table class='border-collapse min-w-full text-sm'>`：表头粘顶 `sticky top-0 bg-muted`；单元格 `border-b border-r border-border px-3 py-2`。
  - 单元格交互：默认显示文本，**双击**变 `<input>` 编辑；`Enter` 提交并下移一行；`Tab` 提交并右移；`Esc` 取消。
  - 提交时用 `stringifyCsvContent(updatedRows)` 写回 `setDraft`。
  - 工具行：「+ 行」「+ 列」「− 行」「− 列」四个按钮。
- 不做虚拟滚动（行多时浏览器可处理 1000 行内的简单 table；超大文件提示）。

### 3. `DiagramEditor.tsx` —— drawio / excalidraw / d2

入参：

```ts
interface Props {
    projectId: string
    path: string
    fileKind: 'drawio' | 'excalidraw' | 'd2'
    content: string                 // 文件源码（drawio xml / excalidraw json / d2 src）
    draft: string
    setDraft: (next: string) => void
    itemId?: string                 // 切换文件时用作 key
    readOnly?: boolean
}
```

- **复用 draw 模块组件，只 import 不修改**：
  ```ts
  import { DrawIoCanvas } from '@/app/(dashboard)/draw/components/canvas/DrawIoCanvas'
  import { ExcalidrawCanvas } from '@/app/(dashboard)/draw/components/canvas/ExcalidrawCanvas'
  import { CodeEditorPanel } from '@/app/(dashboard)/draw/components/CodeEditorPanel'
  import { PreviewPanel } from '@/app/(dashboard)/draw/components/PreviewPanel'
  import { getEngine, type RegisteredEngineId } from '@/app/(dashboard)/draw/lib/engines/registry'
  ```
- **本地状态**：`const [view, setView] = useState<'canvas' | 'source'>('canvas')`（d2 默认 `'source'`，drawio/excalidraw 默认 `'canvas'`）。
- **drawio**（kind === 'drawio'）：
  - `view === 'canvas'`：渲染 `<DrawIoCanvas key={itemId} initialData={draft} onChange={(data) => { const xml = typeof data === 'string' ? data : (data as any)?.xml ?? ''; if (xml && xml !== draft) setDraft(xml) }} />`。
  - `view === 'source'`：`<CodeEditorPanel value={draft} language='xml' onChange={setDraft} />`。
- **excalidraw**（kind === 'excalidraw'）：
  - 用 `_lib/diagram-adapter.ts` 的 `resolveSpaceDiagramState(kind, path, draft)`，里面已经做了反序列化。
  - canvas 模式：`<ExcalidrawCanvas key={itemId} initialData={state.canvasInitialData} onChange={(data) => { const json = JSON.stringify(data, null, 2); if (json !== draft) setDraft(json) }} />`。
  - source 模式：`<CodeEditorPanel value={draft} language='json' onChange={setDraft} />`。
- **d2**：
  - canvas 模式（其实是预览）：`const adapter = getEngine('d2' as RegisteredEngineId)`；用 d2 的 `PreviewPanel`：
    ```tsx
    const [viewport, setViewport] = useState({ scale: 1, x: 0, y: 0 })
    const [fitReq, setFitReq] = useState(0)
    const [resetReq, setResetReq] = useState(0)
    <PreviewPanel adapter={adapter} source={draft} viewport={viewport} onViewportChange={setViewport} fitRequest={fitReq} resetRequest={resetReq} />
    ```
  - source 模式：`<CodeEditorPanel value={draft} language='d2' onChange={setDraft} />`。
- 顶部工具栏（DiagramEditor 内部即可）：`Canvas` / `Source` 切换按钮 + drawio/excalidraw 的「居中 Fit / 100%」按钮（d2 调 setFitReq/setResetReq）。
- 错误降级：用 try/catch 包 JSON.parse / XML 加载，失败时显示 `<SpaceErrorState message='文件内容损坏，可切到源码模式修复' onRetry={() => setView('source')} />`。

### 4. `ImageViewer.tsx` —— 图像

入参：

```ts
interface Props {
    fileKind: 'image' | 'svg'
    mimeType?: string
    extension?: string
    content: string                 // svg 是 utf-8 文本，image 是 base64 编码字符串
    name: string
}
```

- **svg**：`import DOMPurify from 'dompurify'` —— 用 `DOMPurify.sanitize(content, { USE_PROFILES: { svg: true, svgFilters: true } })` 清洗，然后通过 `dangerouslySetInnerHTML` 渲染。**SSR 兼容**：DOMPurify 只在浏览器跑，加 `'use client'`；并在 useMemo 里执行清洗，SSR 时返回空字符串避免渲染。
- **image**（png/jpg/jpeg）：`const mime = mimeType || (extension === '.png' ? 'image/png' : 'image/jpeg')`；`<img src={\`data:${mime};base64,${content}\`} alt={name} className='max-h-full max-w-full object-contain' />`。
- 包装容器：固定 `relative h-full w-full overflow-hidden`，背景棋盘格（透明示意）：
  ```ts
  style={{
      backgroundImage:
          'linear-gradient(45deg, rgba(120,120,120,0.18) 25%, transparent 25%), linear-gradient(-45deg, rgba(120,120,120,0.18) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(120,120,120,0.18) 75%), linear-gradient(-45deg, transparent 75%, rgba(120,120,120,0.18) 75%)',
      backgroundSize: '16px 16px',
      backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
  }}
  ```
- 缩放/平移：可以**先不做无限画布**（保持简单），仅 `<img>` 自适应居中。如时间允许，参考 `PreviewPanel` 的滚轮缩放/拖拽平移思路（不强求本轮）。

## 要修改的文件（1 个）

### `_components/workspace/SpaceEditorHost.tsx`

把占位 `<div>` 替换为真实编辑器路由：

```tsx
switch (fileKind) {
    case 'markdown':      return <MarkdownEditor projectId={projectId} path={path} content={content} draft={draft} setDraft={setDraft} mode={markdownMode} />
    case 'csv':           return <CsvEditor content={content} draft={draft} setDraft={setDraft} mode={csvMode} />
    case 'drawio':
    case 'excalidraw':
    case 'd2':            return <DiagramEditor projectId={projectId} path={path} fileKind={fileKind} content={content} draft={draft} setDraft={setDraft} itemId={item?.id} />
    case 'image':
    case 'svg':           return <ImageViewer fileKind={fileKind} mimeType={item?.mime_type} extension={item?.extension} content={content} name={item?.name ?? path} />
    case 'graphviz':      return <CodeEditorPanel value={draft} language='dot' onChange={setDraft} />  // 简单复用 CodeEditorPanel
    default:              return <pre className='p-4 text-xs'>{content}</pre>
}
```

如果 SpaceEditorHost 当前的 props 不包含 `markdownMode` / `csvMode`，请补到 props 并由 `SpaceShell` 透传（mode 状态在 SpaceShell 里 useState 即可：`const [markdownMode, setMarkdownMode] = useState<'split'|'live'|'read'>('split')`，传给 `SpaceToolbar` 与 `SpaceEditorHost`）。

## 收尾

- 跑 `cd web/app && npx tsc --noEmit`，零错误。出错就修。
- 一句话总结：「4 个编辑器已建 + EditorHost 已接，tsc 通过/未通过；遗留：xx」。
- **不要**：读 `03-design.md`、改 `draw` 模块、改其它已存在文件（除 SpaceEditorHost + SpaceShell 补 mode state 之外）、`git commit`。
