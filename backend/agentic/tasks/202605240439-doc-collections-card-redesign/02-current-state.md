# 02 - 现状分析

- Task ID: 202605240439-doc-collections-card-redesign
- 日期：2026-05-24

数据来源：Explore subagent + 直接 Read。

## 一、数据 schema（不动）

### 前端 DocumentItem（`web/app/src/lib/api.ts:679-696`）

```ts
interface DocumentItem {
    id: string
    collection_id: string
    parent_id?: string | null
    title: string
    icon?: string                  // emoji，仅在标题前 prefix 显示
    content: unknown               // Plate JSON（富文本 AST）
    markdown?: string              // 预生成的 markdown 文本
    framework?: string             // 文档框架描述，只在侧栏
    attachments?: Record<string, unknown>  // {structure, format, reasoning} — agent 抽取产物
    tags: string[]                 // flat string array，无 namespace / color / weight
    sort_order: number
    word_count: number
    is_archived: boolean
    created_by: string
    created_at: string
    updated_at: string
}
```

### 后端存储

- `documents` 表：`tags` 字段为 `jsonb`，存 `["tag1","tag2"]`
- 过滤：`tags::jsonb @> ?::jsonb`（PostgreSQL 包含语义）
- **对比** `diagram_tags` 表：结构化 PK(diagram_id, namespace, tag) + weight + locked

## 二、当前 DocCard 渲染（`doc-collections/page.tsx`）

```tsx
<article className="... rounded-xl border ... shadow-... hover:-translate-y-1 ...">
    <div role="link" onClick={onOpen}>
        {/* 封面区：190px 灰底 #f8f8f8 + 渲染 markdown 前 1800 字 */}
        <div className="h-[190px] bg-[#f8f8f8] px-3 py-3">
            <MarkdownView markdown={preview} theme="things" compact preview />
            <div className="bottom-0 h-14 bg-gradient-to-t from-card via-card/80 to-transparent" />
        </div>
        {/* Body */}
        <div className="p-4">
            <h3 className="line-clamp-2 text-sm font-semibold">
                {doc.icon ? `${doc.icon} ` : ''}{doc.title}
            </h3>
            {/* 标签：最多 4 个，灰色 pill，纯展示 */}
            <div className="flex flex-wrap gap-1.5">
                {doc.tags?.slice(0, 4).map((t) => (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px]">
                        #{t}
                    </span>
                ))}
            </div>
            {/* 元数据：日期 · 字数 · 框架 · 模块数 */}
            <div className="border-t pt-2 text-[11px] text-muted-foreground">
                <span>{formatDate(doc.updated_at, locale)}</span>
                <span>·</span>
                <span>{doc.word_count} 字</span>
                ...
            </div>
        </div>
    </div>
</article>
```

### previewMarkdown 函数

最多 10 个 block / 1800 字 / 过滤代码块（仅显示 "code block preview omitted"）。

## 三、当前标签 UI

### 顶部 tag bar（page.tsx:144-173）

```tsx
{tags.length > 0 && (
    <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setActiveTag(null)} className={activeTag === null ? '...' : '...'}>
            全部 <span>{allDocuments.length}</span>
        </button>
        {tags.map((t) => (
            <button onClick={() => setActiveTag(t.name === activeTag ? null : t.name)} ...>
                #{t.name} <span>{t.count}</span>
            </button>
        ))}
    </div>
)}
```

- **单选**：activeTag: string | null
- 点击同名 tag 第二次清除
- 灰底 pill，活跃态 `bg-foreground text-background`

### 卡片标签

- 最多 `slice(0, 4)`，灰色，纯展示（不可点击）

### 标签管理

- 编辑：仅文档详情页 `<TagInput>`（Enter / 逗号确认）
- **不支持**：重命名 / 合并 / 删除 / 颜色 / 自动建议 / namespace

## 四、API 与后端

- `GET /document-collections/:id/tags` → `[{name, count}]`，无 color/namespace
- `documents.tags` jsonb 字段查询：`WHERE tags::jsonb @> ?::jsonb`（单 tag）
- 多选查询需要 `?: jsonb && jsonb` 改造（OR 语义需后端配合或前端聚合）

**PR1 决断**：多选过滤**在前端聚合**——发一个不带 tag 参数的请求拿全部 doc，前端按选中 tag 集合做 OR filter。规避后端改造。

## 五、跨模块标签对比

| 模块 | tag 结构 | 颜色 | namespace |
|---|---|---|---|
| doc-collections | string[] (jsonb) | 无 | 无 |
| graph-bookmarks | string[] | 无 | 无 |
| **diagram-sets** | 结构化 PK(diagram_id, namespace, tag) + weight + locked | 无 | auto / user |

无任何跨模块共享 tag 服务。短期独立、长期可共享 hash 配色函数。

## 六、已可用未利用的字段

- `doc.icon`（emoji）：当前仅在标题前 prefix；Hero 卡可作为大锚点
- `doc.framework`：当前仅侧栏；卡片可作为副标题
- `doc.attachments.{structure,format,reasoning}`：当前仅详情页右栏；可作为「模块数」元数据（已用）
- `doc.markdown`：当前全文塞进 190px preview；Hero 卡仅抽首段≤80 字 + hover tooltip 显示完整

## 七、视觉资产

- `MarkdownView theme="things"`（Obsidian Things v2.2.3 MIT）：完整 markdown 渲染器，PR1 hover tooltip 复用
- `Skeleton`、`Button` 等 shadcn 组件可用
- lucide-react：`Calendar / FileText / Layers / Tag / Search` 等替代 `·` 分隔符
- 无 cover image / thumbnail 字段
