# 现状分析

## Bug 还原（症状层）

### 浏览器症状

进入 `http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0/space`，左侧文件树点开 `profile-card.md`，默认 Live 模式：渲染区显示 PlateContent 的 placeholder `开始编写...`，无内容。

截图证据：`~/WorkSpace/DataVolume/pics/PixPin_2026-05-25_09-26-34.png`

### 后端实际状态（关键）

```
GET /api/v1/projects/<pid>/space/content?path=profile-card.md →
{
  "revision": { "version_no": 10, "size_bytes": 0,
                "checksum_sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
                "change_summary": "更新 Space 文件",
                "created_at": "2026-05-24T16:33:05Z" },
  "content": "", "size": 0, "line_count": 0
}
```

`e3b0c44...` 是空字符串的 SHA256。**服务端 content 真的是 0 字节**。

### 修订历史

```sql
SELECT version_no, size_bytes, length(content_text), blob_id
FROM project_space_revisions
WHERE item_id = '1f043223-bff5-498a-bd36-d7da16e5bc7c'
ORDER BY version_no DESC LIMIT 5;
```

```
10 |     0 |    0 | f24f0837-...  ← 被覆盖
 9 | 11299 | 6651 | NULL          ← 健康
 8 | 11296 | 6650 | NULL
 7 | 10324 | 5678 | NULL
 6 | 10324 | 5678 | NULL
```

v10 的 `change_summary = "更新 Space 文件"` 正是前端 `useSpaceFile.save()` 硬编码的字符串 —— **写空者是前端**。

## 关键代码路径

### `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts`

```ts
const contentQuery = useQuery({                      // L18
    queryKey: ['space-content', projectId, selectedPath],
    queryFn: () => api.space.content(projectId, selectedPath),
    enabled: !!selectedPath,
})

const [draft, setDraft] = useState('')               // L24  ← 初始 ''

useEffect(() => {                                    // L26-29
    if (!contentQuery.data) return
    setDraft(contentQuery.data.content)              // 异步同步
}, [contentQuery.data?.content])

const isDirty = useMemo(() => {                      // L34-37
    if (!contentQuery.data) return false
    return contentQuery.data.content !== draft       // 中间帧: content="real" vs draft="" → true
}, [contentQuery.data?.content, draft])

useEffect(() => {                                    // L80-92  auto-save
    if (!selectedPath || !item || !isEditableText || !isDirty || saveMutation.isPending) {
        return
    }
    const timer = window.setTimeout(() => { void save() }, 1500)
    return () => { window.clearTimeout(timer) }
}, [draft, isDirty, isEditableText, selectedPath, item?.file_kind, saveMutation.isPending, save])
```

### 失败时序

1. `useSpaceFile` 挂载：draft = `''`，contentQuery 启动，isLoading=true
2. fetch 返回 → render: contentData = `{content: "real text"}`, draft 仍 = `''`（useEffect 还没跑），isDirty = `"real" !== ""` = **true**
3. Effects run（commit 后）：
   - effect A `[content]`: 排队 setDraft("real")
   - effect B `[draft, isDirty, ...]`: isDirty=true → **start 1500ms timer**
4. setState 触发 render 2: draft="real", isDirty=false → effect B re-run → cleanup 旧 timer，return early
5. **正常路径 timer 应被清掉**

但 v10 是空，说明确实跑了 save。可能路径之一：**Plate `MarkdownLiveBody` 在 mount 时通过 onChange 推送了一次空 markdown** → `setDraft("")` → 又一轮 isDirty=true → 这次 contentData 已稳定 → timer 不会被 cleanup → 1.5s 后 save("") → v10。

Plate 0.48 + Slate React 的 `Plate` 组件在某些 normalize 路径下会 fire 一次 onChange，即便 initialValue 已设。`onMarkdownChange` 链路里 800ms 防抖后写入 draft：

```tsx
<Plate onChange={({ value }) => {
    timerRef.current = setTimeout(() => {
        const md = valueToMarkdown(editor, value)
        onMarkdownChange(md)   // → 父组件 (md) => setDraft(md)
    }, 800)
}}>
```

如果 editor.children 由于 `usePlateEditor({value})` 在 mount 一次没生效（codex 找到的根因 A），onChange 会拿到默认空 Slate value，反序列化回空 markdown，写回 draft，触发 auto-save。

### `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`

```tsx
function MarkdownLiveBody({ initialMarkdown, ... }) {
    const initialValue = useMemo(() => {
        const tempEditor = createSpacePlateEditor()
        return parseMarkdownToValue(tempEditor, initialMarkdown)
    }, [])                                                  // mount only
    const editor = usePlateEditor({                         // 没传 id
        plugins: MARKDOWN_EDITOR_PLUGINS,
        components: MARKDOWN_COMPONENTS,
        value: initialValue,
    })
    // ...
}

// 父调用：
<MarkdownLiveBody key={path} initialMarkdown={draft || content} ... />
```

`key={path}` 只在 path 变化时 remount。同一 path 下 content 从空变非空，Plate 不会响应 —— 这是 codex 引用 Plate 源码 (`useMemo([options.id, options.enabled, ...deps])`) 和 Slate React (`useState(() => { editor.children = initialValue; ... })`) 证实的语义：**`usePlateEditor({value})` 仅 mount 一次生效**。

## 数据流（修复前）

```
[Server: profile-card.md v9 (real text)]
        |
        v
SpaceShell mount → useSpaceFile
        |
        ├── contentQuery: undefined → "real"
        ├── draft: ''  (永远 hydrated 之前)
        ├── isDirty: 中间帧 = true
        └── auto-save useEffect: 启动 1500ms timer
        
[MarkdownEditor live mode]
        |
        ├── MarkdownLiveBody mount with initialMarkdown=''
        │     useMemo([]) → initialValue = DEFAULT
        │     usePlateEditor({value: DEFAULT}) → editor.children = empty paragraph
        │
        └── Plate fire onChange (empty value)
              → 800ms debounce → onMarkdownChange('') → setDraft('')
                → draft 从 'real'(若已同步) 变成 '' OR 始终为 ''
                  → isDirty=true 持续
                    → 1500ms 后 save('') → server v10 = 0 bytes
```

## 已知问题

- v10 是前端 bug 制造的，**数据已丢**，需要 restore（v9 仍在历史）
- 用户每次重新打开 profile-card.md 都会触发同一路径 —— v11、v12 等会继续被刷空
- 任何 markdown 文件用户**频繁打开**都会受影响（不只是 profile-card.md）

## 上下游依赖

- `SpaceShell.tsx` 设 `markdownMode='live'` 默认 → 影响所有进入空间的用户
- `SpaceEditorHost.tsx` 把 `fileState.isLoading` 透传 MarkdownEditor → 与本 bug 修复方向无关
- 服务端 `UpdateContent` 接受任何字节数（包括 0）→ 没拒绝空覆盖（后续 P 级强化项，本轮不做）

## 与本次需求相关的接口与配置

- 前端：`api.space.content` / `api.space.updateContent`
- 数据表：`project_space_items` / `project_space_revisions`（不改 schema）
