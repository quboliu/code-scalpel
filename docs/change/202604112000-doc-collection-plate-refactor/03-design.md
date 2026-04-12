# 方案设计：基于 Plate 的文档集模块重构

## 文档信息

- Task ID: `202604112000-doc-collection-plate-refactor`
- 日期: 2026-04-12
- 依赖: 本方案完全取代 `202604111430-doc-editor-upgrade` 中的前端编辑器实现

---

## 一、整体架构

```
┌────────────────────────────────────────────────────────────────────────────┐
│                              /doc-collections                               │
│                           (文档集列表页 — 卡片视图)                          │
│                                                                             │
│    ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐      │
│    │  📘 集合 A   │  │  📗 集合 B   │  │  📙 集合 C   │  │  + 新建     │      │
│    │  12 docs     │  │  5 docs      │  │  8 docs      │  │             │      │
│    │  3 链接      │  │  1 链接      │  │  0 链接      │  │             │      │
│    └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘      │
└────────────────────────────────────────────────────────────────────────────┘

                                      ↓ 点击集合

┌────────────────────────────────────────────────────────────────────────────┐
│                  /doc-collections/:id/documents/:docId                      │
│                                                                             │
│  ┌───────────┐  ┌──────────────────────────────────┐  ┌─────────────────┐ │
│  │  文档树    │  │                                   │  │   右侧面板        │ │
│  │          │  │         Plate Editor              │  │                  │ │
│  │ 📄 文档 1 │  │                                   │  │  ┌────────────┐ │ │
│  │ 📄 文档 2 │  │   # 文档标题                      │  │  │ 反向链接    │ │ │
│  │   └ 子 1  │  │                                   │  │  ├────────────┤ │ │
│  │ 📄 文档 3 │  │   正文 [[双链]] 内容...            │  │  │ 代码集关联  │ │ │
│  │ 📄 文档 4 │  │                                   │  │  ├────────────┤ │ │
│  │          │  │   ⋮⋮ # 段落（块手柄）              │  │  │ 大纲 TOC    │ │ │
│  │ + 新文档  │  │                                   │  │  ├────────────┤ │ │
│  │          │  │   [浮动格式工具栏]                   │  │  │ 模板提取    │ │ │
│  └───────────┘  └──────────────────────────────────┘  └─────────────────┘ │
│                  字数: 1,234 | 块数: 42 | 已保存 ✓                          │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 二、编辑器选型：Plate (udecode)

### 2.1 选型确认

- **底层**：Slate.js 0.100+
- **版本**：Plate 49.x（支持 React >=18.0.0，我们项目是 React 18.3.1 ✅）
- **UI**：Plate UI（shadcn/ui 风格），直接与项目现有 shadcn 组件对齐
- **包结构**：插件化，按需 import
- **协议**：MIT

### 2.2 Plate 包清单

**Core**
```
@udecode/plate
@udecode/plate-common
@udecode/plate-core
slate
slate-react
slate-history
slate-hyperscript
```

**基础编辑能力**
```
@udecode/plate-basic-elements      # 段落、H1-H6
@udecode/plate-basic-marks         # bold/italic/underline/strike/code
@udecode/plate-block-quote
@udecode/plate-code-block          # 代码块 + lowlight
@udecode/plate-heading
@udecode/plate-list                # 无序/有序列表
@udecode/plate-indent
@udecode/plate-indent-list         # 列表缩进增强
@udecode/plate-link
@udecode/plate-media               # 图片/视频/文件
@udecode/plate-table
@udecode/plate-horizontal-rule
@udecode/plate-trailing-block      # 保证文档末尾始终有空块
@udecode/plate-reset-node          # Backspace 重置块类型
```

**交互能力**
```
@udecode/plate-slash-command       # / 菜单
@udecode/plate-dnd                 # 拖拽
@udecode/plate-selection           # 多块选中
@udecode/plate-floating            # 浮动工具栏
@udecode/plate-mention             # @ 或 [[ 提及（配置 trigger）
@udecode/plate-node-id             # 给每个 block 分配稳定 ID
```

**样式/工具**
```
@udecode/plate-highlight
@udecode/plate-font                # 颜色
@udecode/plate-markdown            # Markdown 序列化/反序列化
```

预估 ~25 个 `@udecode` 包。

### 2.3 对比前一轮自研 Tiptap 集成

| 能力 | 前一轮自研（Tiptap） | 本次（Plate） |
|------|---------------------|---------------|
| Slash 菜单 | 自写 ~200 行，有 bug | `SlashInputPlugin` 配置 ~50 行 |
| 拖拽排序 | 未完成 | `DndPlugin` + `BlockMenuPlugin` 开箱即用 |
| 浮动工具栏 | 自写 `BubbleToolbar` + v3 API 坑 | `FloatingToolbar` 组件 |
| `[[` 双链 | 自写 `DocLinkSearch` + 事件监听 | `MentionPlugin` 配置 `trigger: '[['` |
| Markdown 互转 | 自写 ~400 行 parser/serializer | `@udecode/plate-markdown` |
| 页面卡死 | ❌ 有 | ✅ 成熟库已解决 |

---

## 三、数据模型

### 3.1 新增模型

#### DocumentCollection

```go
type DocumentCollection struct {
    ID           uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
    OwnerID      uuid.UUID  `gorm:"type:uuid;not null;index" json:"owner_id"`
    Name         string     `gorm:"type:varchar(255);not null" json:"name"`
    Slug         string     `gorm:"type:varchar(255);not null;uniqueIndex" json:"slug"`
    Icon         string     `gorm:"type:varchar(32)" json:"icon,omitempty"`          // emoji
    Description  string     `gorm:"type:text" json:"description,omitempty"`
    Visibility   string     `gorm:"type:varchar(32);default:'private'" json:"visibility"` // private | public
    Tags         string     `gorm:"type:jsonb;default:'[]'" json:"tags"`
    SortOrder    int        `gorm:"default:0" json:"sort_order"`
    CreatedAt    time.Time  `json:"created_at"`
    UpdatedAt    time.Time  `json:"updated_at"`
}
```

#### Document

```go
type Document struct {
    ID            uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
    CollectionID  uuid.UUID  `gorm:"type:uuid;not null;index" json:"collection_id"`
    ParentID      *uuid.UUID `gorm:"type:uuid;index" json:"parent_id,omitempty"`  // 支持嵌套子文档
    Title         string     `gorm:"type:varchar(255);not null" json:"title"`
    Icon          string     `gorm:"type:varchar(32)" json:"icon,omitempty"`
    Content       string     `gorm:"type:jsonb;not null;default:'[]'" json:"content"`   // Plate JSON
    Markdown      string     `gorm:"type:text" json:"markdown,omitempty"`               // 序列化备份，用于 Prompt 注入 + 全文搜索
    SortOrder     int        `gorm:"default:0" json:"sort_order"`
    WordCount     int        `gorm:"default:0" json:"word_count"`
    BlockCount    int        `gorm:"default:0" json:"block_count"`
    IsArchived    bool       `gorm:"default:false;index" json:"is_archived"`
    CreatedBy     uuid.UUID  `gorm:"type:uuid;not null" json:"created_by"`
    CreatedAt     time.Time  `json:"created_at"`
    UpdatedAt     time.Time  `json:"updated_at"`
}
```

#### CodesetDocument（替代原 CodesetTemplate for documents）

```go
type CodesetDocument struct {
    ID             uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
    ProjectID      uuid.UUID  `gorm:"type:uuid;not null;index" json:"project_id"`
    DocumentID     uuid.UUID  `gorm:"type:uuid;not null;index" json:"document_id"`
    UserID         uuid.UUID  `gorm:"type:uuid;not null;index" json:"user_id"`
    BindingType    string     `gorm:"type:varchar(32);default:'manual'" json:"binding_type"`
    Description    string     `gorm:"type:text" json:"description"`
    Tags           string     `gorm:"type:jsonb;default:'[]'" json:"tags"`
    RelevanceScore *float64   `gorm:"type:numeric(5,2)" json:"relevance_score,omitempty"`
    CreatedAt      time.Time  `json:"created_at"`
    UpdatedAt      time.Time  `json:"updated_at"`
}
```

#### DocumentExtraction（重命名原 TemplateExtraction）

```go
type DocumentExtraction struct {
    ID                 uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
    SourceDocumentID   uuid.UUID  `gorm:"type:uuid;not null;index:idx_doc_extraction_source"`
    ExtractionType     string     `gorm:"type:varchar(32);not null"`  // structure | format | reasoning
    Status             string     `gorm:"type:varchar(32);not null;default:'pending'"`
    ExtractedContent   *string    `gorm:"type:jsonb"`
    EditedContent      *string    `gorm:"type:jsonb"`
    ExtractedMeta      string     `gorm:"type:jsonb;default:'{}'"`
    SavedAsTemplateID  *uuid.UUID `gorm:"type:uuid"`  // 可选：保存为图表模板或普通模板
    ModelProvider      string     `gorm:"type:varchar(64)"`
    ModelName          string     `gorm:"type:varchar(128)"`
    CreatedBy          uuid.UUID  `gorm:"type:uuid;not null"`
    CreatedAt          time.Time
    UpdatedAt          time.Time
}
```

### 3.2 调整的模型

#### DocumentLink（源头泛化）

```go
// 原：source_template_id / source_version_id
// 改：source_type ('document' | 'template') + source_id
type DocumentLink struct {
    ID               uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
    SourceType       string     `gorm:"type:varchar(16);not null;default:'document'"`  // 'document' | 'template'
    SourceID         uuid.UUID  `gorm:"type:uuid;not null;index:idx_doclink_source"`
    TargetDocumentID uuid.UUID  `gorm:"type:uuid;not null;index:idx_doclink_target"`
    AnchorText       string     `gorm:"type:varchar(255)"`
    ContextSnippet   string     `gorm:"type:text"`
    BlockIndex       int        `gorm:"default:0"`
    CreatedAt        time.Time
    UpdatedAt        time.Time
}
```

### 3.3 数据库迁移清单

```sql
-- 015_create_document_collections.up.sql
CREATE TABLE document_collections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    icon VARCHAR(32),
    description TEXT,
    visibility VARCHAR(32) DEFAULT 'private',
    tags JSONB DEFAULT '[]',
    sort_order INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_document_collections_owner ON document_collections(owner_id);

-- 016_create_documents.up.sql
CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    collection_id UUID NOT NULL REFERENCES document_collections(id) ON DELETE CASCADE,
    parent_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    icon VARCHAR(32),
    content JSONB NOT NULL DEFAULT '[]',
    markdown TEXT,
    sort_order INT DEFAULT 0,
    word_count INT DEFAULT 0,
    block_count INT DEFAULT 0,
    is_archived BOOLEAN DEFAULT FALSE,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_documents_collection ON documents(collection_id);
CREATE INDEX idx_documents_parent ON documents(parent_id);
CREATE INDEX idx_documents_archived ON documents(is_archived);

-- 017_create_codeset_documents.up.sql
CREATE TABLE codeset_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id),
    binding_type VARCHAR(32) DEFAULT 'manual',
    description TEXT DEFAULT '',
    tags JSONB DEFAULT '[]',
    relevance_score NUMERIC(5,2),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(project_id, document_id)
);

-- 018_alter_document_links_source.up.sql
ALTER TABLE document_links
    ADD COLUMN IF NOT EXISTS source_type VARCHAR(16) DEFAULT 'document',
    ADD COLUMN IF NOT EXISTS source_id UUID,
    ADD COLUMN IF NOT EXISTS target_document_id UUID;
-- 将现有 source_template_id 数据迁移到 source_id（source_type='template'）
UPDATE document_links SET source_type='template', source_id=source_template_id WHERE source_id IS NULL;
-- target_template_id 暂保留兼容
CREATE INDEX IF NOT EXISTS idx_doclink_target_document ON document_links(target_document_id);

-- 019_create_document_extractions.up.sql
CREATE TABLE document_extractions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    extraction_type VARCHAR(32) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    extracted_content JSONB,
    edited_content JSONB,
    extracted_meta JSONB DEFAULT '{}',
    saved_as_template_id UUID REFERENCES templates(id),
    model_provider VARCHAR(64),
    model_name VARCHAR(128),
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_doc_extraction_source ON document_extractions(source_document_id);
CREATE INDEX idx_doc_extraction_type ON document_extractions(extraction_type);
```

---

## 四、后端服务层

### 4.1 新增 package `pkg/api/doccollection`

```
pkg/api/doccollection/
├── handler.go        # HTTP handlers
├── service.go        # CRUD + list + slug validation
└── dto.go            # request/response DTOs
```

**API 端点**
```
GET    /api/v1/document-collections                  # 列出用户的文档集
POST   /api/v1/document-collections                  # 创建
GET    /api/v1/document-collections/:id              # 详情
PATCH  /api/v1/document-collections/:id              # 更新
DELETE /api/v1/document-collections/:id              # 删除（级联删除文档）
```

### 4.2 新增 package `pkg/api/document`

```
pkg/api/document/
├── handler.go
├── service.go
└── dto.go
```

**API 端点**
```
GET    /api/v1/document-collections/:id/documents    # 列出集合内所有文档（含树结构）
POST   /api/v1/document-collections/:id/documents    # 创建文档
GET    /api/v1/documents/:id                         # 获取单个文档（含 content JSON）
PATCH  /api/v1/documents/:id                         # 更新文档（保存 content + markdown）
DELETE /api/v1/documents/:id                         # 删除
POST   /api/v1/documents/:id/move                    # 移动位置（改 parent_id / sort_order）
GET    /api/v1/documents/search                      # 搜索文档（用于 [[ 补全）
```

### 4.3 调整 `pkg/api/doclink`

- 同步链接端点：`POST /api/v1/documents/:id/links/sync`
- 查询端点：`GET /api/v1/documents/:id/links/outgoing|backlinks`
- 图谱端点：`GET /api/v1/documents/link-graph?center_id=...&depth=2`

### 4.4 调整 `pkg/api/extraction`

- 创建：`POST /api/v1/documents/:id/extract`
- 其他端点 `/api/v1/extractions/:id` 保持

### 4.5 新增 `pkg/api/codesetdocument`（或扩展现有 workspace）

```
POST   /api/v1/documents/:id/codesets        # 绑定代码集
DELETE /api/v1/documents/:id/codesets/:projectId
GET    /api/v1/documents/:id/codesets
```

---

## 五、前端架构

### 5.1 目录结构

```
web/app/src/
├── app/(dashboard)/doc-collections/
│   ├── page.tsx                                  # 列表页
│   ├── [collectionId]/
│   │   ├── page.tsx                              # 集合详情（重定向到第一篇文档）
│   │   └── documents/[documentId]/
│   │       └── page.tsx                          # 文档编辑页
│   └── loading.tsx
│
├── components/doc-collection/                     # 新组件目录
│   ├── editor/
│   │   ├── DocumentEditor.tsx                    # Plate 主容器 (~120 行)
│   │   ├── plugins.ts                            # Plate 插件集合配置
│   │   ├── markdownPlugin.ts                     # Markdown 互转配置
│   │   ├── EditorShell.tsx                       # 布局壳（工具栏 + 编辑器 + 状态栏）
│   │   └── hooks/
│   │       ├── useAutoSave.ts                    # 自动保存
│   │       └── useWordCount.ts
│   │
│   ├── elements/                                  # 自定义 Plate element
│   │   ├── CalloutElement.tsx                    # Callout 块
│   │   ├── CodeEmbedElement.tsx                  # 代码集代码嵌入
│   │   ├── DocLinkElement.tsx                    # [[双链]] 内联
│   │   └── ExtractionBlockElement.tsx            # LLM 提取嵌入
│   │
│   ├── menus/                                     # 自定义菜单
│   │   ├── slashMenuItems.ts                     # / 菜单项配置
│   │   ├── DocLinkCombobox.tsx                   # [[ 搜索弹窗（复用 Mention 输入）
│   │   └── ToolbarButtons.tsx                    # 浮动工具栏按钮
│   │
│   ├── sidebar/
│   │   ├── CollectionSidebar.tsx                 # 左侧文档树
│   │   └── DocumentTreeNode.tsx                  # 递归树节点
│   │
│   ├── panels/
│   │   ├── BacklinksPanel.tsx                    # 反向链接
│   │   ├── CodesetsPanel.tsx                     # 关联代码集
│   │   ├── OutlinePanel.tsx                      # 大纲
│   │   └── ExtractionPanel.tsx                   # 提取结果（复用前一轮视图）
│   │
│   ├── extraction-viewer/                         # 从前一轮移植过来（纯 React，无编辑器依赖）
│   │   ├── StructureView.tsx
│   │   ├── FormatRulesView.tsx
│   │   └── ReasoningFlowView.tsx
│   │
│   ├── DocGraphView.tsx                          # G6 图谱（从前一轮移植）
│   ├── CollectionCard.tsx                        # 列表页卡片
│   └── index.ts                                  # 仅 export 类型和轻量组件，不 re-export 编辑器
```

**关键原则**：
1. `components/doc-collection/index.ts` **只** 导出类型和纯 React 组件（如 `CollectionCard`）
2. `DocumentEditor` **必须** 通过 `dynamic(() => import('...'), { ssr: false })` 加载
3. 任何 Plate 相关 import **不出现** 在 page.tsx 的顶层同步 import 中

### 5.2 Plate 主容器设计

```tsx
// components/doc-collection/editor/DocumentEditor.tsx
'use client'

import { Plate, usePlateEditor } from '@udecode/plate-common/react'
import { editorPlugins } from './plugins'
import { EditorContent } from './EditorContent'

export interface DocumentEditorProps {
  documentId: string
  initialValue: any[]          // Plate JSON
  onChange: (value: any[]) => void
  readOnly?: boolean
}

export function DocumentEditor({ documentId, initialValue, onChange, readOnly }: DocumentEditorProps) {
  const editor = usePlateEditor({
    plugins: editorPlugins,
    value: initialValue,
  })

  return (
    <Plate editor={editor} onChange={({ value }) => onChange(value)}>
      <EditorContent readOnly={readOnly} />
    </Plate>
  )
}
```

### 5.3 插件配置文件

```ts
// components/doc-collection/editor/plugins.ts
import { ParagraphPlugin } from '@udecode/plate-common/react'
import { HeadingPlugin } from '@udecode/plate-heading/react'
import { BlockquotePlugin } from '@udecode/plate-block-quote/react'
import { CodeBlockPlugin } from '@udecode/plate-code-block/react'
import { LinkPlugin } from '@udecode/plate-link/react'
import { ImagePlugin } from '@udecode/plate-media/react'
import { TablePlugin } from '@udecode/plate-table/react'
import { HorizontalRulePlugin } from '@udecode/plate-horizontal-rule/react'
import { BulletedListPlugin, NumberedListPlugin, TodoListPlugin } from '@udecode/plate-list/react'
import { BoldPlugin, ItalicPlugin, UnderlinePlugin, StrikethroughPlugin, CodePlugin } from '@udecode/plate-basic-marks/react'
import { DndPlugin } from '@udecode/plate-dnd'
import { NodeIdPlugin } from '@udecode/plate-node-id'
import { TrailingBlockPlugin } from '@udecode/plate-trailing-block'
import { MentionPlugin, MentionInputPlugin } from '@udecode/plate-mention/react'
import { SlashPlugin, SlashInputPlugin } from '@udecode/plate-slash-command/react'
import { MarkdownPlugin } from '@udecode/plate-markdown'
import { FloatingToolbarPlugin } from '@udecode/plate-floating'
import { BlockSelectionPlugin } from '@udecode/plate-selection/react'

// 自定义 element
import { CalloutPlugin } from '../elements/callout.plugin'
import { CodeEmbedPlugin } from '../elements/code-embed.plugin'
import { DocLinkPlugin } from '../elements/doc-link.plugin'

export const editorPlugins = [
  // Core blocks
  ParagraphPlugin,
  HeadingPlugin,
  BlockquotePlugin,
  CodeBlockPlugin,
  HorizontalRulePlugin,
  BulletedListPlugin,
  NumberedListPlugin,
  TodoListPlugin,
  LinkPlugin,
  ImagePlugin,
  TablePlugin,

  // Marks
  BoldPlugin,
  ItalicPlugin,
  UnderlinePlugin,
  StrikethroughPlugin,
  CodePlugin,

  // Behaviors
  DndPlugin,
  NodeIdPlugin,
  TrailingBlockPlugin,
  BlockSelectionPlugin,
  FloatingToolbarPlugin,

  // Special triggers
  MentionPlugin.configure({
    options: {
      trigger: '[[',
      triggerPreviousCharPattern: /^$|^[\s"']$/,
    },
  }),
  MentionInputPlugin,
  SlashPlugin,
  SlashInputPlugin,

  // Custom
  CalloutPlugin,
  CodeEmbedPlugin,
  DocLinkPlugin,    // 替代默认 MentionElement 的渲染

  // IO
  MarkdownPlugin,
]
```

### 5.4 双链实现策略

**使用 Plate MentionPlugin，自定义 trigger 为 `[[`**

- 当用户输入 `[[`，MentionInputPlugin 打开一个 combobox
- combobox 调用 `api.documents.search(query)`
- 用户选择后，插入一个 `mention` 类型的内联节点
- 我们用 `DocLinkElement` 覆盖 `mention` 的渲染：
  - 显示为 `[[文档名]]` 样式
  - 点击跳转到目标文档
  - hover 显示预览卡片

```tsx
// components/doc-collection/elements/DocLinkElement.tsx
import { PlateElement } from '@udecode/plate-common/react'
import Link from 'next/link'

export function DocLinkElement({ attributes, children, element }: any) {
  const { documentId, title } = element
  return (
    <PlateElement attributes={attributes} element={element} asChild>
      <Link
        href={`/doc-collections/.../documents/${documentId}`}
        className="doc-link inline-flex items-center rounded px-1 py-0.5 text-primary bg-primary/10 hover:bg-primary/20 transition-colors font-medium"
        contentEditable={false}
      >
        <span>[[{title}]]</span>
        {children}
      </Link>
    </PlateElement>
  )
}
```

### 5.5 Slash 菜单项设计

```ts
// components/doc-collection/menus/slashMenuItems.ts
export const slashMenuGroups = [
  {
    heading: '基础块',
    items: [
      { label: '文本', description: '普通段落', icon: '¶', value: 'paragraph' },
      { label: 'H1', description: '大标题', icon: 'H1', value: 'h1' },
      { label: 'H2', description: '中标题', icon: 'H2', value: 'h2' },
      { label: 'H3', description: '小标题', icon: 'H3', value: 'h3' },
      { label: '无序列表', description: 'Bullet list', icon: '•', value: 'ul' },
      { label: '有序列表', description: 'Numbered list', icon: '1.', value: 'ol' },
      { label: '任务列表', description: 'Todo list', icon: '☐', value: 'todo' },
      { label: '引用', description: 'Blockquote', icon: '"', value: 'blockquote' },
      { label: '分割线', description: 'Divider', icon: '─', value: 'hr' },
    ],
  },
  {
    heading: '进阶块',
    items: [
      { label: '代码块', description: '语法高亮', icon: '</>', value: 'code' },
      { label: '表格', description: '可调整大小', icon: '▦', value: 'table' },
      { label: '图片', description: '上传或粘贴', icon: '🖼', value: 'image' },
      { label: 'Callout', description: '提示块', icon: '💡', value: 'callout' },
    ],
  },
  {
    heading: '知识关联',
    items: [
      { label: '文档链接', description: '[[双链]]引用', icon: '🔗', value: 'doc-link-trigger' },
      { label: '代码嵌入', description: '嵌入代码片段', icon: '📦', value: 'code-embed' },
    ],
  },
]
```

### 5.6 自动保存

```ts
// components/doc-collection/editor/hooks/useAutoSave.ts
export function useAutoSave({
  documentId,
  value,
  delay = 2000,
  enabled,
}: {
  documentId: string
  value: any[]
  delay?: number
  enabled: boolean
}) {
  const [status, setStatus] = useState<'idle' | 'editing' | 'saving' | 'saved' | 'error'>('idle')
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const initializedRef = useRef(false)

  useEffect(() => {
    if (!enabled) return
    // Skip first call (initialization)
    if (!initializedRef.current) {
      initializedRef.current = true
      return
    }

    setStatus('editing')
    if (timerRef.current) clearTimeout(timerRef.current)

    timerRef.current = setTimeout(async () => {
      setStatus('saving')
      try {
        // Serialize to markdown using Plate markdown plugin
        const markdown = await serializeToMarkdown(value)  // helper calling Plate's serializer
        await api.documents.update(documentId, { content: value, markdown })
        setStatus('saved')
        setTimeout(() => setStatus((s) => (s === 'saved' ? 'idle' : s)), 2000)
      } catch (e) {
        console.warn('[AutoSave] failed', e)
        setStatus('error')
      }
    }, delay)

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [value, documentId, delay, enabled])

  return status
}
```

关键：`enabled` 由页面层传入，值为 `currentUser.id === document.created_by`（未授权用户不触发 auto-save，避免 403 循环）。

### 5.7 页面组装

```tsx
// app/(dashboard)/doc-collections/[collectionId]/documents/[documentId]/page.tsx
'use client'

import dynamic from 'next/dynamic'
import { useQuery } from '@tanstack/react-query'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { CollectionSidebar } from '@/components/doc-collection/sidebar/CollectionSidebar'
import { BacklinksPanel } from '@/components/doc-collection/panels/BacklinksPanel'
import { OutlinePanel } from '@/components/doc-collection/panels/OutlinePanel'

const DocumentEditorShell = dynamic(
  () => import('@/components/doc-collection/editor/EditorShell').then(m => m.EditorShell),
  { ssr: false, loading: () => <Skeleton className="h-[600px]" /> }
)

export default function DocumentPage() {
  // ... query document + collection
  return (
    <div className="grid grid-cols-[240px_1fr_280px] gap-3 h-[calc(100vh-64px)]">
      <CollectionSidebar collectionId={collectionId} activeDocumentId={documentId} />
      <DocumentEditorShell document={document} />
      <div className="flex flex-col gap-3">
        <OutlinePanel documentId={documentId} />
        <BacklinksPanel documentId={documentId} />
      </div>
    </div>
  )
}
```

**SSR 隔离**：`DocumentEditorShell` 是唯一会 import Plate 的组件，`dynamic({ ssr: false })` 保证服务端不触碰 Slate。

---

## 六、数据迁移策略

### 6.1 迁移目标

把旧 `templates WHERE kind='document'` 的每一条，连同其 `template_versions`，迁移到新的 `document_collections` + `documents`。

### 6.2 迁移规则

- 每个旧 `Template(kind='document')` → 一个新 `DocumentCollection`（name/slug 保留）
- 该 template 的最新 default version → 一个 `Document`（title 来自 version.title，content 从 template_body 解析）
- 旧 `TemplateVersion.content_json`（如果存在）→ 无法直接用（Tiptap JSON），**忽略**，统一从 Markdown 重新生成 Plate JSON
- Markdown → Plate JSON：用 `@udecode/plate-markdown` 的 `deserializeMd()`

### 6.3 迁移脚本

```go
// scripts/migrate_document_templates_to_collections.go
// 或作为一次性的 admin endpoint
func MigrateDocumentTemplates(db *gorm.DB) error {
    var templates []models.Template
    db.Where("kind = ?", "document").Find(&templates)

    for _, t := range templates {
        // 1. Create DocumentCollection
        coll := models.DocumentCollection{
            OwnerID: *t.OwnerID,
            Name: t.Name,
            Slug: t.Slug + "-migrated",
            Description: t.Summary,
            Visibility: t.Visibility,
            Tags: t.Tags,
        }
        db.Create(&coll)

        // 2. Find latest version
        var version models.TemplateVersion
        db.Where("template_id = ?", t.ID).Order("version_no DESC").First(&version)

        // 3. Convert Markdown → Plate JSON (via a helper calling JS through node subprocess,
        //    or implement a minimal Go markdown → Plate JSON converter)
        plateJSON := convertMarkdownToPlateJSON(version.TemplateBody)

        // 4. Create Document
        doc := models.Document{
            CollectionID: coll.ID,
            Title: version.Title,
            Content: plateJSON,
            Markdown: version.TemplateBody,
            CreatedBy: *t.OwnerID,
        }
        db.Create(&doc)
    }
    return nil
}
```

**简化**：Markdown → Plate JSON 的转换在 Go 中实现成本高。**替代方案**：迁移脚本只写 markdown 字段，Plate JSON 字段留空 `[]`；前端加载文档时如果 `content` 为空但 `markdown` 有值，就在前端用 Plate markdown 插件反序列化一次，然后 PATCH 写回。**这样完全复用前端 Plate 的解析能力，避免 Go 侧实现。**

### 6.4 迁移启动方式

- 提供一个 admin-only HTTP 端点：`POST /api/v1/admin/migrate-document-templates`
- 管理员调用一次完成迁移
- 迁移完成后，前端文档集列表就能看到迁移结果

---

## 七、实施分期

### Phase 0：清理 + 依赖安装（0.5 天）

1. 删除 `components/doc-editor/` / `components/doc-links/` / `components/codeset-context/` / `components/extraction-viewer/`（先 git rm 但不 commit，待新代码就绪一起提交）
2. 卸载 23 个 Tiptap 相关包
3. 安装 Plate 核心包 + UI 包（~25 个 `@udecode` 包 + slate 相关）
4. 验证 `npx tsc --noEmit` 删除旧引用后能过

### Phase 1：最小可用编辑器（1.5 天）

**目标**：一个文档能打开、编辑、保存

1. 数据库迁移 015-016：`document_collections` + `documents` 表
2. Go 模型 `DocumentCollection` + `Document` + AutoMigrate 注册
3. 后端 `pkg/api/doccollection/` + `pkg/api/document/` CRUD + 路由
4. 前端 `components/doc-collection/editor/`：
   - `plugins.ts` — 只注册基础块插件（段落、H1-H6、列表、代码块、引用、链接、表格）
   - `DocumentEditor.tsx` — Plate 主容器
   - `EditorShell.tsx` — 壳（工具栏 + 编辑器 + 状态栏）
   - `useAutoSave.ts`
5. 前端 `app/(dashboard)/doc-collections/`：
   - 列表页（简易版）
   - 详情/编辑页
6. 首次端到端验证：创建文档集 → 创建文档 → 编辑保存 → 刷新能看到

### Phase 2：Slash 菜单 + 拖拽 + 浮动工具栏（1 天）

1. 启用 `SlashPlugin` + `SlashInputPlugin`
2. 定义 `slashMenuItems.ts`
3. 启用 `DndPlugin` + `BlockSelectionPlugin` + `NodeIdPlugin`
4. 启用 `FloatingToolbarPlugin` + 自定义按钮
5. 启用 `TrailingBlockPlugin`（末尾自动空块）
6. CSS 样式对齐 shadcn

### Phase 3：双链（1 天）

1. 数据库迁移 018：调整 `document_links` 表
2. 后端 `pkg/api/doclink/` 调整：按 `source_type='document'` 查询
3. 前端 `MentionPlugin` 配置 `trigger: '[['`
4. `DocLinkElement.tsx` — 覆盖渲染
5. `DocLinkCombobox.tsx` — 调用 `api.documents.search`
6. `BacklinksPanel.tsx` — 右侧面板
7. 保存时调用 `/api/v1/documents/:id/links/sync`

### Phase 4：文档集侧边栏 + 文档树 + 嵌套（0.5 天）

1. `CollectionSidebar.tsx` + `DocumentTreeNode.tsx`
2. 后端支持 `parent_id` 查询和树形返回
3. 创建/删除/重命名文档交互

### Phase 5：数据迁移（0.5 天）

1. 迁移 admin endpoint
2. 旧 `/doc-templates/[id]`（文档类）重定向到新路径
3. 旧 `/doc-templates` 列表页只展示图表类

### Phase 6：代码集关联（0.5 天）

1. 数据库迁移 017：`codeset_documents` 表
2. 后端 codesetdocument 接口
3. 前端 `CodesetsPanel.tsx`

### Phase 7：P1 高级功能（1 天，时间允许就做）

- OutlinePanel + WordCount
- Callout 自定义 element
- CodeEmbed 自定义 element + 选择器
- DocGraphView 移植

### Phase 8：LLM 提取可视化移植（0.5 天）

- 移植 `StructureView` / `FormatRulesView` / `ReasoningFlowView`（纯 React 无编辑器依赖，低风险）
- 调整 API 从 template_id 改为 document_id

### Phase 9：集成测试 + 文档（0.5 天）

1. 端到端冒烟：创建集合 → 创建文档 → 编辑 → [[双链]] → 反向链接 → 图谱
2. 旧数据迁移验证
3. 04-verification.md + 05-delivery.md

**预计总工期：6~7 天**（P0 部分 4.5 天内完成）

---

## 八、回滚方案

| 层面 | 回滚方式 |
|------|----------|
| 前端 | `git revert` 本次任务的所有 commit，Plate 依赖通过 `package.json` diff 回滚 |
| 后端 | 新表 015-019 通过 down migration 回滚；旧 templates 表未触动 |
| 数据 | 新表为独立表，回滚不影响旧数据 |
| 用户访问 | 新旧路径并存，回滚只需把前端 redirect 拿掉 |

---

## 九、验证方案

| 验证项 | 方法 | 通过标准 |
|--------|------|----------|
| Plate 编辑器加载 | 浏览器打开文档页 | **页面不卡死**，editor 渲染 |
| 基础编辑 | 输入文本、切换块类型 | 所有基础块工作正常 |
| Slash 菜单 | 输入 `/` | 菜单弹出，选择后正确插入块 |
| 拖拽 | 拖拽块 | 块位置正确更新 |
| 浮动工具栏 | 选中文本 | 工具栏出现，格式应用正确 |
| `[[` 双链 | 输入 `[[` + 搜索词 | combobox 弹出，选择后插入 docLink |
| 反向链接 | 创建两篇互相引用的文档 | BacklinksPanel 正确展示 |
| 自动保存 | 编辑后等待 2s | 状态栏显示 "Saved ✓" |
| 数据迁移 | 执行 admin endpoint | 旧文档类 Template 变成新 collection + document |
| 导航不卡死 | 编辑器出错场景 | **侧边栏导航始终可用**（Error Boundary 隔离） |

---

## 十、与前一轮任务的关系

- **前一轮任务目录 `202604111430-doc-editor-upgrade` 保留**，新增 `06-superseded-by.md` 说明由本任务取代
- **前一轮的交付文档保留**作为历史
- **前一轮的数据库表**：
  - `document_links` — 继续使用（调整 source 字段）
  - `template_extractions` — 保留，后续逐步迁移到 `document_extractions`
  - `content_json` 字段 — 不再使用，但不删除
- **前一轮的前端代码**：**全部删除**
- **前一轮的后端代码**：保留，语义调整
