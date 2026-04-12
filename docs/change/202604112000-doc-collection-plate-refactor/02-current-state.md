# 现状分析：基于 Plate 的文档集重构前置状态

## 文档信息

- Task ID: `202604112000-doc-collection-plate-refactor`
- 日期: 2026-04-11

---

## 一、前一轮遗留的前端代码（将被删除）

### 1.1 `components/doc-editor/` （~18 个文件）

自研 Tiptap v3 集成，当前状态：**有严重 bug，页面卡死无法导航**

```
components/doc-editor/
├── DocEditor.tsx                    ← 主容器
├── TiptapEditor.tsx                 ← Tiptap 核心封装
├── EditorToolbar.tsx
├── BubbleToolbar.tsx
├── SlashCommand.tsx
├── OutlinePanel.tsx
├── StatusBar.tsx
├── EditorErrorBoundary.tsx
├── blocks/CalloutBlock.tsx
├── extensions/
│   ├── callout.ts
│   ├── code-embed.ts
│   ├── doc-link.ts
│   ├── extraction-block.ts
│   └── slash-command.ts
├── hooks/useAutoSave.ts
├── utils/
│   ├── tiptap-config.ts
│   ├── markdown-serializer.ts
│   └── markdown-parser.ts
└── index.ts
```

**去向**：**全部删除**。新方案用 Plate，自研扩展代码无法复用。

### 1.2 `components/doc-links/`

```
components/doc-links/
├── BacklinksPanel.tsx
├── DocGraphView.tsx               ← G6 图谱
├── DocLinkSearch.tsx              ← Tiptap [[ 搜索弹窗
└── index.ts
```

**去向**：
- `BacklinksPanel.tsx` / `DocGraphView.tsx` — **思想保留，代码重写**（放到新的 `doc-collection/` 下）
- `DocLinkSearch.tsx` — **删除**，用 Plate Mention Plugin 的 combobox 替代

### 1.3 `components/codeset-context/` + `components/extraction-viewer/`

```
components/codeset-context/
└── CodesetPanel.tsx

components/extraction-viewer/
├── ExtractionPanel.tsx
├── StructureView.tsx
├── FormatRulesView.tsx
├── ReasoningFlowView.tsx
└── index.ts
```

**去向**：
- `CodesetPanel.tsx` — **代码重写**（需要绑定到 document 而非 template）
- 提取可视化三件套 — **代码基本保留**，只改数据接口（从 extraction + template_id 改为 extraction + document_id）

---

## 二、前一轮遗留的后端代码

### 2.1 数据模型（全部保留，语义重新定位）

```go
// internal/models/
├── template.go                   ← 保留，服务于图表模板（Mermaid/Graphviz/D2/PlantUML）
├── template_version.go            ← 保留，仅图表模板使用
├── document_link.go               ← 保留，但 source 从 template 改为 document
├── template_extraction.go         ← 重命名 → document_extraction.go（或新增）
└── codeset_template.go            ← 保留，仅图表模板使用
```

### 2.2 API 包

```
pkg/api/
├── template/       ← 保留，专用于图表模板
├── doclink/        ← 保留，调整 source 字段
├── extraction/     ← 保留，调整 source_template_id → source_document_id
└── (新增)
    ├── doccollection/
    └── document/
```

### 2.3 数据库迁移

```
scripts/migrations/
├── 011_add_content_json_to_template_versions     ← 保留（图表模板也可能需要）
├── 012_create_document_links                     ← 保留，但 source_template_id 改为通用 source_id + source_type
├── 013_extend_codeset_templates                  ← 保留
├── 014_create_template_extractions               ← 保留
├── 015 (新增) create_document_collections
├── 016 (新增) create_documents
├── 017 (新增) create_codeset_documents
├── 018 (新增) alter_document_links_source_type
└── 019 (新增) create_document_extractions (或者让 014 扩展)
```

---

## 三、现有页面

### 3.1 `/doc-templates` 列表页

`web/app/src/app/(dashboard)/doc-templates/page.tsx`

当前实现：显示所有 `Template`（同时包含文档类和图表类）。

**改造**：
- 过滤只显示 `kind=diagram`
- 或完全拆分：`/doc-templates`（图表） + `/doc-collections`（文档）

### 3.2 `/doc-templates/[templateId]` 详情页

`web/app/src/app/(dashboard)/doc-templates/[templateId]/page.tsx`

当前实现：Mermaid 分支走原 textarea + GraphRenderer；Markdown 分支走 DocEditor（**卡死**）。

**改造**：
- Markdown 分支完全移除，替换为重定向到 `/doc-collections/[collectionId]/documents/[documentId]`
- Mermaid 分支保留，独立为图表模板专用页面

### 3.3 旧 DocEditor 的动态导入

```tsx
const DocEditor = dynamic(
    () => import('@/components/doc-editor/DocEditor').then((mod) => mod.DocEditor),
    { ssr: false }
)
```

**删除**。新 Plate Editor 也需要 `ssr: false`，但目录、命名完全换掉。

---

## 四、现有 Plate 相关依赖

```bash
$ grep "@udecode" web/app/package.json
(空)
```

**未安装**。需要新增：
```
@udecode/plate              # 元包
@udecode/plate-core
@udecode/plate-common
@udecode/plate-basic-elements
@udecode/plate-basic-marks
@udecode/plate-block-quote
@udecode/plate-code-block
@udecode/plate-heading
@udecode/plate-list
@udecode/plate-link
@udecode/plate-media
@udecode/plate-table
@udecode/plate-horizontal-rule
@udecode/plate-slash-command
@udecode/plate-mention
@udecode/plate-dnd
@udecode/plate-floating
@udecode/plate-selection
@udecode/plate-markdown       # Markdown 序列化/反序列化
slate
slate-react
slate-history
```

同时安装 shadcn 样式的 Plate UI 组件（`plate-ui`），以对齐现有 UI 体系。

---

## 五、现有 Tiptap 依赖

前一轮安装的 23 个 Tiptap 包目前仍在 `package.json` 中：

```
@tiptap/react
@tiptap/pm
@tiptap/starter-kit
@tiptap/extension-placeholder
@tiptap/extension-typography
@tiptap/extension-highlight
@tiptap/extension-task-list
@tiptap/extension-task-item
@tiptap/extension-table
@tiptap/extension-table-row
@tiptap/extension-table-cell
@tiptap/extension-table-header
@tiptap/extension-image
@tiptap/extension-link
@tiptap/extension-code-block-lowlight
@tiptap/extension-dropcursor
@tiptap/extension-character-count
@tiptap/extension-color
@tiptap/extension-text-style
@tiptap/extension-underline
@tiptap/extension-horizontal-rule
lowlight
```

**清理策略**：`doc-editor/` 全部删除后，这些包没有代码引用，在最后一个 Phase 做 `npm uninstall` 一次性移除。

---

## 六、现有数据

线上数据库当前状态（Docker 容器 `codescalpel-postgres`）：

| 表 | 行数（估计） | 说明 |
|----|-------------|------|
| templates | 多（文档类 + 图表类混合） | 需要分离 |
| template_versions | 多 | 需要分离 |
| document_links | 空 | 前一轮创建但未写入数据 |
| template_extractions | 空 | 前一轮创建但未写入数据 |
| codeset_templates | 少量绑定 | 保留 |

**迁移策略**：
1. 先建新表 `document_collections` / `documents`
2. 写迁移脚本：`templates WHERE kind='document'` → 生成对应 `document_collections` + `documents`
3. 迁移 `template_body` (Markdown) → Plate JSON（用 Plate 的 markdown 插件程序化解析）
4. 保留旧 `templates` 行不删除，标记 `migrated_to_document_id`（可选）

---

## 七、路由冲突分析

| 旧路由 | 新路由 | 冲突 | 处理 |
|--------|--------|------|------|
| `/doc-templates` | `/doc-collections` (新) | 无 | 分别挂载 |
| `/doc-templates/[id]` | `/doc-collections/[id]/documents/[docId]` | 无 | 分别挂载 |
| `GET /api/v1/templates` | `GET /api/v1/document-collections` | 无 | 分别挂载 |
| `POST /api/v1/templates/:id/versions` | `PATCH /api/v1/documents/:id` | 无 | 语义不同 |

**结论**：新旧路径可以无冲突并存一段时间，数据迁移完成后再通过前端 redirect 把旧路径导到新路径。

---

## 八、已知问题

1. **前一轮页面卡死 bug 未解决**：Tiptap 集成层的复杂 bug。本任务通过整体换掉编辑器根治。
2. **403 自动保存错误**：前一轮对系统模板触发 auto-save 被拒。新方案通过 `document.owner_id` 权限检查避免。
3. **旧 `doc-editor` 的 barrel import**：新方案完全不 re-export 重型组件，barrel 只 export 类型和纯函数。
