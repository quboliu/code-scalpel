# 方案设计：Notion 级 Block Editor + 双链知识网络 + 模板提取可视化（v2）

## 文档信息

- Task ID: `202604111430-doc-editor-upgrade`
- 日期: 2026-04-11
- 修订: v2（根据用户反馈全面重构：对标 Notion 体验、双链一等公民、提取结果可视化可编辑）

---

## 一、整体架构

```
┌───────────────────────────────────────────────────────────────────────────┐
│                           文档编辑器页面                                    │
│                                                                           │
│  ┌──────┐  ┌──────────────────────────────────┐  ┌─────────────────────┐  │
│  │      │  │         Tiptap Block Editor       │  │     侧边面板         │  │
│  │ 大纲  │  │  ┌──────────────────────────────┐ │  │  ┌───────────────┐ │  │
│  │ 导航  │  │  │ / Slash Command 面板         │ │  │  │ 反向链接       │ │  │
│  │      │  │  │ 浮动工具栏                    │ │  │  │ (Backlinks)   │ │  │
│  │ # H1  │  │  │ 拖拽排序                     │ │  │  ├───────────────┤ │  │
│  │ ## H2 │  │  │ [[双链]] 搜索弹窗            │ │  │  │ 代码集关联     │ │  │
│  │ ## H2 │  │  │ 代码嵌入 Block               │ │  │  │ (Codesets)    │ │  │
│  │  ### │  │  │ 提取结果 Block               │ │  │  ├───────────────┤ │  │
│  │      │  │  └──────────────────────────────┘ │  │  │ 模板提取       │ │  │
│  │      │  │                                    │  │  │ (Extraction)  │ │  │
│  └──────┘  └──────────────────────────────────┘  │  ├───────────────┤ │  │
│                                                    │  │ 版本历史       │ │  │
│                                                    │  └───────────────┘ │  │
│                                                    └─────────────────────┘  │
├───────────────────────────────────────────────────────────────────────────┤
│  字数: 1,234 │ Block: 42 │ 出链: 5 │ 入链: 3 │ 已保存 ✓ │ v3           │
└───────────────────────────────────────────────────────────────────────────┘

                    ┌─────────────────────────┐
                    │   文档关系图谱 (G6)       │
                    │   ◉ ── ◉ ── ◉           │
                    │   │         │           │
                    │   ◉ ── ◉    ◉           │
                    └─────────────────────────┘
```

---

## 二、编辑器选型：Tiptap（ProseMirror）

### 2.1 为什么不选 Monaco

| 维度 | Monaco | Tiptap |
|------|--------|--------|
| 定位 | 代码编辑器 | 富文本/Block 编辑器 |
| 编辑体验 | 面向开发者的源码编辑 | 面向用户的所见即所得 |
| Block 操作 | 不支持 | 原生支持块级拖拽、排序、嵌套 |
| Slash Command | 不支持 | 原生扩展支持 |
| 自定义 Block | 不支持 | 核心能力——可创建代码嵌入、双链、提取结果等自定义 Block |
| 浮动工具栏 | 不支持 | 原生 BubbleMenu 支持 |
| Markdown 互转 | 就是 Markdown | 通过 @tiptap/pm 扩展支持双向转换 |
| 样式定制 | 有限 | Headless，完全可用 Tailwind 定制 |
| Notion 对标 | ❌ 完全不同范式 | ✅ 业界 Notion-clone 标准选型 |

**结论：Monaco 是代码编辑器，做不出 Notion 体验。Tiptap 是唯一正确选择。**

### 2.2 Tiptap 技术栈

```
核心:
  @tiptap/react              # React 集成
  @tiptap/pm                 # ProseMirror 核心
  @tiptap/starter-kit        # 基础扩展包（段落、标题、列表、代码块等）

内置扩展:
  @tiptap/extension-placeholder       # 占位文本
  @tiptap/extension-typography        # 排版优化
  @tiptap/extension-highlight         # 高亮
  @tiptap/extension-task-list         # 任务列表
  @tiptap/extension-task-item         # 任务项
  @tiptap/extension-table             # 表格
  @tiptap/extension-table-row
  @tiptap/extension-table-cell
  @tiptap/extension-table-header
  @tiptap/extension-image             # 图片
  @tiptap/extension-link              # 链接
  @tiptap/extension-code-block-lowlight  # 代码块语法高亮
  @tiptap/extension-dropcursor        # 拖拽光标
  @tiptap/extension-character-count   # 字数统计
  @tiptap/extension-color             # 文字颜色
  @tiptap/extension-underline         # 下划线

自定义扩展（需要自行开发）:
  extension-slash-command     # Slash Command 面板
  extension-doc-link          # [[双链]] 节点
  extension-code-embed        # 代码嵌入 Block
  extension-callout           # Callout 提示块
  extension-extraction-block  # 提取结果 Block

辅助:
  lowlight                    # 代码块语法高亮引擎
  @tiptap/html                # HTML 序列化（可选）
```

### 2.3 数据格式

Tiptap 使用 ProseMirror JSON 作为内部数据格式：

```json
{
  "type": "doc",
  "content": [
    {
      "type": "heading",
      "attrs": { "level": 1 },
      "content": [{ "type": "text", "text": "文档标题" }]
    },
    {
      "type": "paragraph",
      "content": [
        { "type": "text", "text": "这是一段正文，包含 " },
        {
          "type": "docLink",
          "attrs": { "templateId": "uuid-xxx", "title": "另一篇文档" }
        },
        { "type": "text", "text": " 的引用。" }
      ]
    },
    {
      "type": "codeEmbed",
      "attrs": {
        "projectId": "uuid-yyy",
        "filePath": "pkg/api/template/handler.go",
        "startLine": 45,
        "endLine": 60,
        "language": "go"
      }
    }
  ]
}
```

**存储策略**：

- `TemplateVersion.content_json`（新增 JSONB 字段）→ 存储 Tiptap JSON，作为编辑器的 source of truth
- `TemplateVersion.TemplateBody`（保留 TEXT 字段）→ 存储 Markdown 序列化结果，用于 Prompt 注入和导出
- 每次保存时同时写入两个字段，Markdown 由 Tiptap JSON 自动序列化生成

---

## 三、模块一：Block Editor 详细设计

### 3.1 组件架构

```
components/doc-editor/
├── DocEditor.tsx                 # 主容器，组装所有子组件
├── TiptapEditor.tsx              # Tiptap 编辑器核心封装
├── EditorToolbar.tsx             # 顶部固定工具栏（视图模式切换、保存等）
├── BubbleToolbar.tsx             # 浮动格式工具栏（选中文本时出现）
├── SlashCommand.tsx              # Slash Command 面板
├── OutlinePanel.tsx              # 大纲导航侧边栏
├── StatusBar.tsx                 # 底部状态栏
├── DragHandle.tsx                # Block 拖拽手柄
├── blocks/
│   ├── CodeBlock.tsx             # 代码块（lowlight 语法高亮）
│   ├── ImageBlock.tsx            # 图片块（上传 + 渲染 + 缩放）
│   ├── TableBlock.tsx            # 表格块
│   ├── CalloutBlock.tsx          # Callout 提示块
│   ├── CodeEmbedBlock.tsx        # 代码嵌入块（自定义）
│   ├── DocLinkNode.tsx           # [[双链]] 内联节点（自定义）
│   └── ExtractionBlock.tsx       # 提取结果块（自定义）
├── extensions/
│   ├── slash-command.ts          # Slash Command Tiptap 扩展
│   ├── doc-link.ts               # 双链 Tiptap 扩展
│   ├── code-embed.ts             # 代码嵌入 Tiptap 扩展
│   ├── callout.ts                # Callout Tiptap 扩展
│   ├── extraction-block.ts       # 提取结果 Tiptap 扩展
│   └── drag-handle.ts            # 拖拽手柄扩展
├── hooks/
│   ├── useAutoSave.ts            # 自动保存
│   ├── useOutline.ts             # 大纲提取
│   ├── useImageUpload.ts         # 图片上传
│   └── useDocLinks.ts            # 双链解析与管理
└── utils/
    ├── markdown-serializer.ts    # Tiptap JSON → Markdown 序列化
    ├── markdown-parser.ts        # Markdown → Tiptap JSON 反序列化（导入用）
    └── tiptap-config.ts          # 扩展集合配置
```

### 3.2 Slash Command 设计

输入 `/` 时弹出命令面板，支持模糊搜索：

```
┌─ / 命令 ─────────────────────────┐
│ 🔍 搜索命令...                    │
│                                   │
│ 基础块                            │
│   ¶  正文          普通段落       │
│   H1 一级标题      大标题         │
│   H2 二级标题      中标题         │
│   H3 三级标题      小标题         │
│   • 无序列表                      │
│   1. 有序列表                     │
│   ☐ 任务列表      可勾选列表      │
│   " 引用          块引用          │
│   ─ 分割线                        │
│                                   │
│ 高级块                            │
│   </> 代码块       语法高亮       │
│   📊 表格          可编辑表格      │
│   🖼️ 图片          上传或粘贴      │
│   💡 Callout      提示/警告/信息   │
│                                   │
│ 知识关联                           │
│   🔗 文档链接      [[双链]]引用    │
│   📦 代码嵌入      嵌入代码片段    │
│   🧠 模板提取      提取文档模板    │
└───────────────────────────────────┘
```

### 3.3 浮动工具栏（BubbleMenu）

选中文本时浮动出现：

```
┌──────────────────────────────────────────────────┐
│  B  I  U  S  </> 🔗  🎨  H  ¶  •  "  ✂️ 📋     │
│  粗 斜 下 删 代码 链接 高亮 标题 段落 列表 引用    │
└──────────────────────────────────────────────────┘
```

### 3.4 拖拽排序

每个 Block 左侧显示拖拽手柄（⋮⋮），鼠标悬停时出现：

```
  ⋮⋮ # 一级标题
  ⋮⋮ 这是一段正文...
  ⋮⋮ - 列表项一
     - 列表项二
  ⋮⋮ ```go
     func main() {}
     ```
```

使用 `@tiptap/extension-dropcursor` + 自定义 NodeView 实现。

### 3.5 图片上传

- 拖拽图片到编辑器 → 自动上传到 S3 → 插入 ImageBlock
- Ctrl+V 粘贴剪贴板图片 → 同上
- Slash Command `/图片` → 弹出文件选择器 → 同上
- 上传中显示进度条占位 Block
- 上传完成后渲染图片，支持拖拽缩放和对齐

后端端点：
```
POST /api/templates/:id/images
Content-Type: multipart/form-data
→ { url: string, key: string }
```

### 3.6 自动保存

```
内容变更 → 300ms 防抖 → 序列化为 JSON + Markdown
→ 保存到 localStorage（即时草稿）
→ 5s 无操作 → 调用后端创建草稿版本
→ 状态栏显示保存状态（编辑中... / 保存中... / 已保存 ✓）
```

### 3.7 Markdown 互转

**导入**（Markdown → Tiptap JSON）：
- 用于现有 TemplateBody 数据迁移
- 用于用户粘贴 Markdown 文本
- 使用 `@tiptap/pm` 的 Markdown parser

**导出**（Tiptap JSON → Markdown）：
- 每次保存时自动序列化
- 用于 Prompt 注入（现有生成管线依赖 Markdown 文本）
- 用于用户导出
- 自定义节点的序列化规则：
  - `docLink` → `[[文档标题]]`
  - `codeEmbed` → ` ```language\n代码内容\n``` `（带来源注释）
  - `callout` → `> [!type]\n> 内容`
  - `extractionBlock` → 纯文本内容

### 3.8 主题与样式

编辑器使用 Tailwind CSS 定制样式，与 shadcn/ui 设计语言统一：

```css
/* 编辑器容器 */
.tiptap-editor {
  @apply prose prose-sm dark:prose-invert max-w-none;
  @apply focus:outline-none;
}

/* Block 悬停效果 */
.tiptap-editor > * {
  @apply relative rounded-sm;
  @apply hover:bg-accent/5 transition-colors;
}

/* Slash Command 面板 */
.slash-command-menu {
  @apply bg-popover text-popover-foreground;
  @apply rounded-md border shadow-md;
}
```

---

## 四、模块二：双链知识网络详细设计

### 4.1 核心概念

借鉴 SiYuan/Obsidian 的双链设计：

- **出链（Outgoing Links）**：当前文档中 `[[引用]]` 的其他文档
- **入链/反向链接（Backlinks）**：其他文档中 `[[引用]]` 了当前文档
- **文档关系图谱**：以图结构可视化所有文档的链接关系

### 4.2 数据模型

#### 新增 DocumentLink 模型

```go
type DocumentLink struct {
    ID               uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
    
    // 源文档（出链方）
    SourceTemplateID uuid.UUID `gorm:"type:uuid;not null;index:idx_doclink_source"`
    SourceVersionID  uuid.UUID `gorm:"type:uuid;not null"`
    
    // 目标文档（被引用方）
    TargetTemplateID uuid.UUID `gorm:"type:uuid;not null;index:idx_doclink_target"`
    
    // 链接上下文
    AnchorText       string    `gorm:"type:varchar(255)"`  // [[显示文本]]
    ContextSnippet   string    `gorm:"type:text"`          // 链接所在段落的摘要
    BlockIndex       int       `gorm:"type:int"`           // 链接所在的 Block 序号
    
    CreatedAt        time.Time
    UpdatedAt        time.Time
}
```

#### 数据库迁移

```sql
CREATE TABLE document_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_template_id UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
    source_version_id UUID NOT NULL REFERENCES template_versions(id) ON DELETE CASCADE,
    target_template_id UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
    anchor_text VARCHAR(255),
    context_snippet TEXT,
    block_index INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(source_template_id, source_version_id, target_template_id, block_index)
);

CREATE INDEX idx_doclink_source ON document_links(source_template_id);
CREATE INDEX idx_doclink_target ON document_links(target_template_id);
CREATE INDEX idx_doclink_source_version ON document_links(source_version_id);
```

### 4.3 双链解析流程

```
用户保存文档 → 后端接收 Tiptap JSON + Markdown
→ 解析 JSON 中所有 type="docLink" 的节点
→ 提取 { targetTemplateId, anchorText, blockIndex }
→ 与数据库中的现有链接做 diff
→ 删除不再存在的链接，新增新的链接，更新已有链接的上下文
→ 返回更新后的出链/入链计数
```

```go
// pkg/api/doclink/service.go
func (s *Service) SyncLinks(ctx context.Context, 
    sourceTemplateID, sourceVersionID uuid.UUID, 
    links []ParsedLink) error {
    
    // 1. 查询当前版本的所有现有链接
    // 2. diff：新增 / 删除 / 更新
    // 3. 批量操作数据库
    // 4. 返回操作结果
}

type ParsedLink struct {
    TargetTemplateID uuid.UUID
    AnchorText       string
    ContextSnippet   string
    BlockIndex       int
}
```

### 4.4 `[[双链]]` 编辑器交互

#### DocLink Tiptap 扩展

```typescript
// extensions/doc-link.ts
import { Node, mergeAttributes } from '@tiptap/core'

export const DocLink = Node.create({
  name: 'docLink',
  group: 'inline',
  inline: true,
  atom: true,  // 不可编辑的原子节点

  addAttributes() {
    return {
      templateId: { default: null },
      title: { default: '' },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-doc-link]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, {
      'data-doc-link': '',
      class: 'doc-link',
    }), `[[${HTMLAttributes.title}]]`]
  },

  // 输入规则：输入 [[ 触发搜索面板
  addInputRules() {
    return [
      // 检测 [[ 后弹出搜索
    ]
  },
})
```

#### 搜索弹窗

输入 `[[` 后弹出文档搜索面板：

```
┌─ 链接文档 ────────────────────────┐
│ 🔍 搜索文档...                     │
│                                    │
│ 📄 分布式系统核心概念               │
│    最近编辑: 2 小时前               │
│                                    │
│ 📄 云原生数据库设计                 │
│    最近编辑: 昨天                   │
│                                    │
│ 📄 HTTP 协议对比分析               │
│    最近编辑: 3 天前                 │
│                                    │
│ ─── 创建新文档 ───                 │
│ + 创建 "搜索词" 并链接             │
└────────────────────────────────────┘
```

#### 链接渲染

双链在编辑器中以特殊样式渲染：

```
正文中提到了 [[分布式系统核心概念]] 中的 CAP 定理。
               ^^^^^^^^^^^^^^^^^^^^^^^^
               蓝色下划线，hover 弹出预览卡片
```

悬停预览卡片：

```
┌─ 分布式系统核心概念 ──────────────┐
│ # 分布式系统核心概念               │
│                                    │
│ ## CAP 定理                        │
│ CAP 定理指出，在一个分布式...      │
│                                    │
│ ## 一致性模型                      │
│ 强一致性、最终一致性、因果...      │
│                                    │
│ [打开文档 →]                       │
└────────────────────────────────────┘
```

### 4.5 反向链接面板

编辑器右侧面板展示所有引用了当前文档的其他文档：

```
┌─ 反向链接 (3) ─────────────────────┐
│                                     │
│ 📄 云原生数据库设计                  │
│ "...参考了 [[本文档]] 中的分布式     │
│  事务章节来设计跨节点..."            │
│ [跳转 →]                            │
│                                     │
│ 📄 微服务架构实践                    │
│ "...在 [[本文档]] 中提到的 CAP       │
│  定理基础上，我们选择了..."          │
│ [跳转 →]                            │
│                                     │
│ 📄 系统设计面试指南                  │
│ "...建议先阅读 [[本文档]] 了解       │
│  基础概念..."                       │
│ [跳转 →]                            │
│                                     │
│ ─── 未链接提及 (1) ───              │
│ 📄 缓存策略总结                     │
│ "...分布式系统核心概念中提到的..."   │
│ [创建链接]                          │
└─────────────────────────────────────┘
```

**"未链接提及"功能**：通过全文搜索找到提及了当前文档标题但未建立 `[[双链]]` 的文档，提示用户创建链接。

### 4.6 文档关系图谱

使用已有的 @antv/g6 构建文档关系网络图：

```
components/doc-links/
├── BacklinksPanel.tsx          # 反向链接面板
├── DocLinkSearch.tsx           # [[双链]] 搜索弹窗
├── DocLinkPreview.tsx          # 链接悬停预览卡片
├── DocGraphView.tsx            # 文档关系图谱（G6）
└── UnlinkedMentions.tsx        # 未链接提及检测
```

图谱设计：

- **节点**：每个文档为一个节点，大小按链接数缩放
- **边**：有向边表示引用关系（A → B 表示 A 引用了 B）
- **颜色**：当前文档高亮，直接关联文档次高亮，其他文档淡化
- **交互**：点击节点跳转到文档，hover 显示文档摘要
- **布局**：力导向布局（@antv/g6 的 force layout）

### 4.7 API 端点

```
# 获取文档的出链
GET /api/templates/:id/links/outgoing
Response: { links: [{ target_template: {...}, anchor_text, context_snippet }] }

# 获取文档的反向链接
GET /api/templates/:id/links/backlinks
Response: { links: [{ source_template: {...}, anchor_text, context_snippet }] }

# 同步文档链接（保存时调用）
POST /api/templates/:id/versions/:versionId/links/sync
Body: { links: [{ target_template_id, anchor_text, block_index }] }

# 搜索文档（用于 [[ 搜索弹窗）
GET /api/templates/search?q=xxx&kind=document&limit=10
Response: { items: [{ id, name, slug, summary }] }

# 获取文档关系图谱数据
GET /api/templates/link-graph?center_id=xxx&depth=2
Response: { nodes: [...], edges: [...] }

# 检测未链接提及
GET /api/templates/:id/links/unlinked-mentions
Response: { mentions: [{ template: {...}, snippet, count }] }
```

---

## 五、模块三：代码集深度关联设计

### 5.1 数据模型扩展

#### 扩展 CodesetTemplate

```go
type CodesetTemplate struct {
    // 现有字段保留
    ID         uuid.UUID  `gorm:"type:uuid;primaryKey"`
    ProjectID  uuid.UUID  `gorm:"type:uuid;not null"`
    TemplateID uuid.UUID  `gorm:"type:uuid;not null"`
    VersionID  *uuid.UUID `gorm:"type:uuid"`
    UserID     uuid.UUID  `gorm:"type:uuid;not null"`
    CreatedAt  time.Time

    // 新增字段
    BindingType    string  `gorm:"type:varchar(32);default:'manual'"`
    Description    string  `gorm:"type:text"`
    Tags           string  `gorm:"type:jsonb;default:'[]'"`
    RelevanceScore *float64 `gorm:"type:numeric(5,2)"`
    UpdatedAt      time.Time
}
```

### 5.2 代码嵌入 Block

自定义 Tiptap 节点，可在文档中嵌入代码集的代码片段：

```typescript
// extensions/code-embed.ts
export const CodeEmbed = Node.create({
  name: 'codeEmbed',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      projectId: { default: null },
      projectName: { default: '' },
      filePath: { default: '' },
      startLine: { default: 1 },
      endLine: { default: 1 },
      language: { default: '' },
      content: { default: '' },  // 缓存的代码内容
    }
  },
})
```

渲染效果：

```
┌─ 📦 my-go-project / pkg/api/template/handler.go:45-60 ──────────┐
│                                                                    │
│  45 │ func (h *Handler) CreateTemplate(c *gin.Context) {           │
│  46 │     var req CreateTemplateRequest                             │
│  47 │     if err := c.ShouldBindJSON(&req); err != nil {           │
│  48 │         c.JSON(400, gin.H{"error": err.Error()})             │
│  49 │         return                                                │
│  50 │     }                                                         │
│  ...│                                                              │
│  60 │ }                                                             │
│                                                                    │
│  [刷新代码] [在代码集中打开 ↗] [移除]                               │
└────────────────────────────────────────────────────────────────────┘
```

### 5.3 Slash Command 中的代码搜索

通过 `/代码` 或 `/code` 触发代码嵌入流程：

```
1. Slash Command → 选择"代码嵌入"
2. 弹出代码集选择器（仅显示已关联的代码集）
3. 搜索代码符号（函数名、类型名等）
4. 选择代码片段范围
5. 插入 CodeEmbed Block
```

### 5.4 代码集关联面板

与 v1 设计类似，但增加了 Block 嵌入的入口：

```
┌─ 关联代码集 ──────────────────────┐
│ [+ 添加关联]                       │
│                                    │
│ 📦 my-go-project                   │
│ 标签: architecture, api            │
│ 描述: 本文档的核心代码实现          │
│ [嵌入代码] [查看概要] [解绑]        │
│                                    │
│ 📦 auth-service                    │
│ 标签: security                     │
│ [嵌入代码] [查看概要] [解绑]        │
└────────────────────────────────────┘
```

---

## 六、模块四：LLM 模板提取可视化详细设计

### 6.1 核心设计理念

**提取结果不是一段文本，而是一组可视化的、可交互的、可编辑的 Block。**

用户需要：
1. **看到**提取了什么——每个提取维度的结果以专门的可视化形式呈现
2. **编辑**提取结果——可以修改、删除、重新排列每个提取块
3. **对比**原文和提取结果——左右对比，逐段高亮
4. **保存**——编辑完成后保存为模板版本

### 6.2 数据模型

#### TemplateExtraction 模型

```go
type TemplateExtraction struct {
    ID                uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
    SourceTemplateID  uuid.UUID  `gorm:"type:uuid;not null;index"`
    SourceVersionID   uuid.UUID  `gorm:"type:uuid;not null"`
    SourceArtifactID  *uuid.UUID `gorm:"type:uuid;index"`
    
    ExtractionType    string     `gorm:"type:varchar(32);not null"`
    // "structure" | "format" | "reasoning"
    
    Status            string     `gorm:"type:varchar(32);not null;default:'pending'"`
    // "pending" | "processing" | "completed" | "failed"
    
    // 提取结果——结构化 JSON，不同 type 有不同 schema
    ExtractedContent  string     `gorm:"type:jsonb"`
    
    // 用户编辑后的版本
    EditedContent     *string    `gorm:"type:jsonb"`
    
    // 提取元信息
    ExtractedMeta     string     `gorm:"type:jsonb;default:'{}'"`
    
    // 如果已保存为模板版本
    SavedAsVersionID  *uuid.UUID `gorm:"type:uuid"`
    
    ModelProvider     string     `gorm:"type:varchar(64)"`
    ModelName         string     `gorm:"type:varchar(128)"`
    
    CreatedBy         uuid.UUID  `gorm:"type:uuid;not null"`
    CreatedAt         time.Time
    UpdatedAt         time.Time
}
```

### 6.3 三种提取的可视化形式

#### A. 结构提取——结构树 + 骨架编辑器

提取结果是文档的章节骨架，以可编辑的树形结构呈现：

```json
{
  "type": "structure",
  "sections": [
    {
      "level": 1,
      "title": "{{主题名称}}",
      "placeholder": "文档标题，应概括核心主题",
      "children": [
        {
          "level": 2,
          "title": "背景与动机",
          "placeholder": "说明为什么需要讨论这个主题",
          "content_hints": ["问题现状", "行业趋势", "技术演进"],
          "children": []
        },
        {
          "level": 2,
          "title": "核心概念",
          "placeholder": "列出并解释关键概念",
          "content_hints": ["概念定义", "概念关系", "示例说明"],
          "children": [
            {
              "level": 3,
              "title": "{{概念A}}",
              "placeholder": "详细解释第一个核心概念"
            }
          ]
        }
      ]
    }
  ]
}
```

可视化渲染：

```
┌─ 结构提取结果 ────────────────────────────────────┐
│                                                     │
│  📐 文档骨架                                        │
│                                                     │
│  ┌─ H1 {{主题名称}} ──────────────── [✏️] [🗑️] ──┐ │
│  │  💡 文档标题，应概括核心主题                      │ │
│  │                                                  │ │
│  │  ┌─ H2 背景与动机 ──────────── [✏️] [🗑️] ──┐  │ │
│  │  │  💡 说明为什么需要讨论这个主题               │  │ │
│  │  │  标签: 问题现状 | 行业趋势 | 技术演进        │  │ │
│  │  └──────────────────────────────────────────┘  │ │
│  │                                                  │ │
│  │  ┌─ H2 核心概念 ───────────── [✏️] [🗑️] ──┐  │ │
│  │  │  💡 列出并解释关键概念                      │  │ │
│  │  │                                             │  │ │
│  │  │  ┌─ H3 {{概念A}} ────── [✏️] [🗑️] ──┐   │  │ │
│  │  │  │  💡 详细解释第一个核心概念            │   │  │ │
│  │  │  └──────────────────────────────────┘   │  │ │
│  │  │  [+ 添加子章节]                          │  │ │
│  │  └──────────────────────────────────────────┘  │ │
│  │  [+ 添加章节]                                   │ │
│  └──────────────────────────────────────────────── ┘ │
│                                                     │
│  [保存为模板骨架 💾]  [导出 Markdown]               │
└─────────────────────────────────────────────────────┘
```

每个章节节点可以：
- 编辑标题和 placeholder 文本
- 拖拽调整层级和顺序
- 添加/删除子节点
- 编辑内容提示标签

#### B. 格式提取——规则卡片组

提取结果是一组排版规则，每条规则以卡片形式呈现：

```json
{
  "type": "format",
  "rules": [
    {
      "category": "heading",
      "rule": "标题使用三层结构（H1-H2-H3），H1 仅用于文档标题",
      "example": "# 文档标题\n## 章节\n### 子章节",
      "confidence": 0.95
    },
    {
      "category": "list",
      "rule": "关键概念使用无序列表，步骤说明使用有序列表",
      "example": "- 概念A\n- 概念B\n\n1. 第一步\n2. 第二步",
      "confidence": 0.88
    },
    {
      "category": "code",
      "rule": "代码示例在概念说明后紧跟，使用完整可运行的代码片段",
      "example": "```go\nfunc main() {\n    fmt.Println(\"hello\")\n}\n```",
      "confidence": 0.92
    }
  ]
}
```

可视化渲染：

```
┌─ 格式提取结果 ────────────────────────────────────┐
│                                                     │
│  🎨 排版规则 (6 条)                                 │
│                                                     │
│  ┌─ 📝 标题使用规则 ──────── 置信度: 95% ── [✏️] ┐ │
│  │  规则: 标题使用三层结构（H1-H2-H3），            │ │
│  │        H1 仅用于文档标题                         │ │
│  │                                                  │ │
│  │  示例:                                           │ │
│  │  ┌──────────────────────────┐                   │ │
│  │  │ # 文档标题                │                   │ │
│  │  │ ## 章节                   │                   │ │
│  │  │ ### 子章节                │                   │ │
│  │  └──────────────────────────┘                   │ │
│  └──────────────────────────────────────────────── ┘ │
│                                                     │
│  ┌─ 📋 列表使用规则 ──────── 置信度: 88% ── [✏️] ┐ │
│  │  规则: 关键概念使用无序列表，                     │ │
│  │        步骤说明使用有序列表                       │ │
│  │  ...                                             │ │
│  └──────────────────────────────────────────────── ┘ │
│                                                     │
│  [+ 添加规则]  [保存为格式模板 💾]                  │
└─────────────────────────────────────────────────────┘
```

每条规则卡片可以：
- 编辑规则描述
- 编辑/替换示例
- 调整置信度（或删除低置信度规则）
- 添加新规则
- 拖拽排序

#### C. 思路提取——逻辑流程图 + 大纲

提取结果是论述逻辑链，以流程图+可编辑大纲的混合形式呈现：

```json
{
  "type": "reasoning",
  "pattern": "problem-analysis-solution",
  "pattern_label": "问题→分析→方案",
  "flow": [
    {
      "role": "introduction",
      "label": "问题引入",
      "description": "通过真实场景/数据引出核心问题",
      "techniques": ["场景描述", "数据引用", "痛点罗列"]
    },
    {
      "role": "analysis",
      "label": "多维分析",
      "description": "从多个维度深入分析问题",
      "techniques": ["对比分析", "优劣权衡", "案例举证"],
      "sub_steps": [
        { "label": "维度A分析", "description": "..." },
        { "label": "维度B分析", "description": "..." }
      ]
    },
    {
      "role": "synthesis",
      "label": "方案综合",
      "description": "基于分析结果给出方案建议",
      "techniques": ["方案对比", "推荐理由", "适用条件"]
    },
    {
      "role": "conclusion",
      "label": "总结与展望",
      "description": "总结核心观点，展望未来方向",
      "techniques": ["要点回顾", "实践建议", "趋势预判"]
    }
  ]
}
```

可视化渲染——流程图（水平流程）+ 可编辑细节：

```
┌─ 思路提取结果 ────────────────────────────────────┐
│                                                     │
│  🧠 论述模式: 问题→分析→方案                        │
│                                                     │
│  ┌────────┐    ┌────────┐    ┌────────┐    ┌─────┐ │
│  │ 问题引入 │ → │ 多维分析 │ → │ 方案综合 │ → │ 总结 │ │
│  └────┬───┘    └────┬───┘    └────┬───┘    └──┬──┘ │
│       │             │             │            │    │
│       ▼             ▼             ▼            ▼    │
│                                                     │
│  ┌─ 1. 问题引入 ──────────────────── [✏️] [🗑️] ─┐ │
│  │  通过真实场景/数据引出核心问题                    │ │
│  │  技法: 场景描述 | 数据引用 | 痛点罗列            │ │
│  └──────────────────────────────────────────────── ┘ │
│                                                     │
│  ┌─ 2. 多维分析 ──────────────────── [✏️] [🗑️] ─┐ │
│  │  从多个维度深入分析问题                          │ │
│  │  技法: 对比分析 | 优劣权衡 | 案例举证            │ │
│  │  ├─ 2.1 维度A分析                               │ │
│  │  └─ 2.2 维度B分析                               │ │
│  └──────────────────────────────────────────────── ┘ │
│                                                     │
│  ┌─ 3. 方案综合 ──────────────────── [✏️] [🗑️] ─┐ │
│  │  基于分析结果给出方案建议                        │ │
│  │  技法: 方案对比 | 推荐理由 | 适用条件            │ │
│  └──────────────────────────────────────────────── ┘ │
│                                                     │
│  ┌─ 4. 总结与展望 ─────────────────  [✏️] [🗑️] ─┐ │
│  │  总结核心观点，展望未来方向                      │ │
│  │  技法: 要点回顾 | 实践建议 | 趋势预判            │ │
│  └──────────────────────────────────────────────── ┘ │
│                                                     │
│  [+ 添加步骤]  [保存为思路模板 💾]                  │
└─────────────────────────────────────────────────────┘
```

### 6.4 逐段对比视图

提取时可切换到对比模式，左侧原文、右侧提取结果，逐段对应：

```
┌─ 对比视图 ─────────────────────────────────────────┐
│                                                      │
│  原文                       │  提取结果（结构）       │
│ ─────────────────────────── │ ────────────────────── │
│                             │                        │
│  # 分布式系统核心概念       │  # {{主题名称}}         │
│  ~~~~~~~~~~~~~~~~~~~~~~     │  ~~~~~~~~~~~~~~~~~~    │
│                             │  💡 文档标题            │
│                             │                        │
│  ## 背景                    │  ## 背景与动机          │
│  分布式系统是由多个...      │  {{背景描述}}           │
│  近年来随着微服务...        │  💡 说明为什么需要...    │
│  ~~~~~~~~~~~~~~~~~~~~~~     │  ~~~~~~~~~~~~~~~~~~    │
│                             │                        │
│  ## CAP 定理                │  ## 核心概念            │
│  CAP 定理指出...            │  {{概念列表}}           │
│  - C: 一致性                │  💡 列出并解释...       │
│  - A: 可用性                │                        │
│  - P: 分区容忍              │  ### {{概念A}}          │
│  ~~~~~~~~~~~~~~~~~~~~~~     │  ~~~~~~~~~~~~~~~~~~    │
│                             │                        │
└──────────────────────────────────────────────────────┘
```

色彩标注：
- 🟢 **绿色**：成功对应的章节
- 🟡 **黄色**：部分对应（结构有调整）
- 🔴 **红色**：未能对应的内容

### 6.5 提取结果在编辑器中的嵌入

提取完成后，结果可以作为 ExtractionBlock 直接嵌入到文档中（通过 Slash Command `/模板提取`）：

```typescript
// extensions/extraction-block.ts
export const ExtractionBlock = Node.create({
  name: 'extractionBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      extractionId: { default: null },
      extractionType: { default: 'structure' },
      summary: { default: '' },
    }
  },
})
```

渲染效果（折叠态）：

```
┌─ 🧠 思路提取: 问题→分析→方案模式 ───── [展开] [编辑] [删除] ─┐
│  提取自: 分布式系统核心概念 v3 │ 2026-04-11                     │
└────────────────────────────────────────────────────────────────┘
```

### 6.6 Prompt 预览

用户可以预览提取结果将如何注入到生成 Prompt 中：

```
┌─ Prompt 注入预览 ───────────────────────────────────┐
│                                                       │
│  📋 System Prompt 注入:                               │
│  ┌──────────────────────────────────────────────────┐ │
│  │ ...（原有 system prompt）...                      │ │
│  │                                                   │ │
│  │ 【论述思路参考】                                   │ │
│  │ 请按照以下论述模式组织文档：                        │ │
│  │ 1. 问题引入：通过真实场景引出核心问题              │ │
│  │ 2. 多维分析：从多个维度深入分析...                 │ │
│  │ 3. 方案综合：基于分析结果给出建议...               │ │
│  │ 4. 总结与展望：总结核心观点...                     │ │
│  └──────────────────────────────────────────────────┘ │
│                                                       │
│  📋 Instruction Prompt 注入:                          │
│  ┌──────────────────────────────────────────────────┐ │
│  │ 【排版格式要求】                                   │ │
│  │ - 标题使用三层结构（H1-H2-H3）                    │ │
│  │ - 关键概念使用无序列表                             │ │
│  │ - 代码示例紧跟概念说明                             │ │
│  └──────────────────────────────────────────────────┘ │
│                                                       │
│  📋 ThemeConfig.framework 注入:                       │
│  ┌──────────────────────────────────────────────────┐ │
│  │ # {{主题名称}}                                    │ │
│  │ ## 背景与动机                                     │ │
│  │ {{背景描述}}                                      │ │
│  │ ## 核心概念                                       │ │
│  │ {{概念列表}}                                      │ │
│  │ ...                                               │ │
│  └──────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────┘
```

### 6.7 API 端点

```
# 发起提取（从模板版本）
POST /api/templates/:id/versions/:versionId/extract
Body: {
  extraction_type: "structure" | "format" | "reasoning",
  model_provider?: string,
  model_name?: string
}
Response: { extraction_id: string, status: "pending" }

# 发起提取（从 Artifact）
POST /api/artifacts/:artifactId/extract
Body: { extraction_type, target_template_id? }
Response: { extraction_id: string, status: "pending" }

# 流式获取提取进度和结果（SSE）
GET /api/extractions/:id/stream
→ SSE: { event: "progress", data: { stage, percent } }
→ SSE: { event: "partial", data: { partial_content } }
→ SSE: { event: "complete", data: { extracted_content } }

# 获取提取结果
GET /api/extractions/:id
Response: { id, status, extraction_type, extracted_content, edited_content, ... }

# 更新提取结果（用户编辑后）
PUT /api/extractions/:id
Body: { edited_content: {...} }

# 保存为模板版本
POST /api/extractions/:id/save-as-version
Body: {
  template_id: string,
  title: string,
  injection_targets: {
    theme_config_framework?: boolean,
    system_prompt_append?: boolean,
    instruction_prompt_append?: boolean
  }
}
Response: { version_id, version_no }

# 获取 Prompt 注入预览
POST /api/extractions/:id/prompt-preview
Body: { template_id, version_id }
Response: { system_prompt_preview, instruction_prompt_preview, framework_preview }

# 获取模板的所有提取历史
GET /api/templates/:id/extractions?type=structure&page=1&page_size=20
```

---

## 七、数据库迁移汇总

```sql
-- 1. TemplateVersion 新增 content_json 字段
ALTER TABLE template_versions 
  ADD COLUMN content_json JSONB;
-- 现有数据迁移：将 template_body (Markdown) 转换为 Tiptap JSON 初始化 content_json
-- 迁移脚本需要调用 Markdown → Tiptap JSON 转换逻辑

-- 2. CodesetTemplate 扩展
ALTER TABLE codeset_templates 
  ADD COLUMN binding_type VARCHAR(32) DEFAULT 'manual',
  ADD COLUMN description TEXT DEFAULT '',
  ADD COLUMN tags JSONB DEFAULT '[]',
  ADD COLUMN relevance_score NUMERIC(5,2),
  ADD COLUMN updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX idx_codeset_templates_tags ON codeset_templates USING gin(tags);

-- 3. DocumentLink 新表
CREATE TABLE document_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_template_id UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
    source_version_id UUID NOT NULL REFERENCES template_versions(id) ON DELETE CASCADE,
    target_template_id UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
    anchor_text VARCHAR(255),
    context_snippet TEXT,
    block_index INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(source_template_id, source_version_id, target_template_id, block_index)
);
CREATE INDEX idx_doclink_source ON document_links(source_template_id);
CREATE INDEX idx_doclink_target ON document_links(target_template_id);

-- 4. TemplateExtraction 新表
CREATE TABLE template_extractions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_template_id UUID NOT NULL REFERENCES templates(id),
    source_version_id UUID NOT NULL REFERENCES template_versions(id),
    source_artifact_id UUID REFERENCES generation_artifacts(id),
    extraction_type VARCHAR(32) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    extracted_content JSONB,
    edited_content JSONB,
    extracted_meta JSONB DEFAULT '{}',
    saved_as_version_id UUID REFERENCES template_versions(id),
    model_provider VARCHAR(64),
    model_name VARCHAR(128),
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_extraction_source ON template_extractions(source_template_id, source_version_id);
CREATE INDEX idx_extraction_type ON template_extractions(extraction_type);
CREATE INDEX idx_extraction_status ON template_extractions(status);
```

---

## 八、后端服务层架构

### 8.1 新增服务

```
pkg/api/
├── doclink/
│   ├── handler.go       # 双链 API
│   ├── service.go       # 双链业务逻辑（解析、同步、图谱查询）
│   └── dto.go           # 请求/响应 DTO
├── extraction/
│   ├── handler.go       # 提取 API
│   ├── service.go       # 提取业务逻辑（LLM 调用、结果解析）
│   ├── prompts.go       # 三种提取维度的 Prompt 模板
│   └── dto.go
└── context/
    ├── handler.go       # 代码集上下文 API
    └── service.go       # 上下文查询（符号搜索、代码片段）
```

### 8.2 路由注册扩展

```go
// pkg/api/router.go

// 双链
doclink := r.Group("/api")
{
    doclink.GET("/templates/:id/links/outgoing", doclinkHandler.GetOutgoing)
    doclink.GET("/templates/:id/links/backlinks", doclinkHandler.GetBacklinks)
    doclink.POST("/templates/:id/versions/:versionId/links/sync", doclinkHandler.Sync)
    doclink.GET("/templates/search", doclinkHandler.Search)
    doclink.GET("/templates/link-graph", doclinkHandler.GetGraph)
    doclink.GET("/templates/:id/links/unlinked-mentions", doclinkHandler.GetUnlinkedMentions)
}

// 提取
extraction := r.Group("/api")
{
    extraction.POST("/templates/:id/versions/:versionId/extract", extractionHandler.Create)
    extraction.POST("/artifacts/:artifactId/extract", extractionHandler.CreateFromArtifact)
    extraction.GET("/extractions/:id", extractionHandler.Get)
    extraction.GET("/extractions/:id/stream", extractionHandler.Stream)
    extraction.PUT("/extractions/:id", extractionHandler.Update)
    extraction.POST("/extractions/:id/save-as-version", extractionHandler.SaveAsVersion)
    extraction.POST("/extractions/:id/prompt-preview", extractionHandler.PromptPreview)
    extraction.GET("/templates/:id/extractions", extractionHandler.List)
}

// 代码集上下文
ctx := r.Group("/api/projects/:id/context")
{
    ctx.GET("/summary", contextHandler.GetSummary)
    ctx.GET("/symbols", contextHandler.SearchSymbols)
    ctx.GET("/snippet", contextHandler.GetSnippet)
}

// 图片上传
templates.POST("/templates/:id/images", templateHandler.UploadImage)
```

---

## 九、前端组件总览

```
components/
├── doc-editor/                      # Block Editor 核心
│   ├── DocEditor.tsx                # 主容器
│   ├── TiptapEditor.tsx             # Tiptap 封装
│   ├── BubbleToolbar.tsx            # 浮动格式工具栏
│   ├── SlashCommand.tsx             # / 命令面板
│   ├── OutlinePanel.tsx             # 大纲导航
│   ├── StatusBar.tsx                # 底部状态栏
│   ├── DragHandle.tsx               # Block 拖拽手柄
│   ├── blocks/                      # 自定义 Block 组件
│   │   ├── CodeBlock.tsx
│   │   ├── ImageBlock.tsx
│   │   ├── TableBlock.tsx
│   │   ├── CalloutBlock.tsx
│   │   ├── CodeEmbedBlock.tsx       # 代码集代码嵌入
│   │   ├── DocLinkNode.tsx          # [[双链]] 节点
│   │   └── ExtractionBlock.tsx      # 提取结果嵌入块
│   ├── extensions/                  # Tiptap 自定义扩展
│   │   ├── slash-command.ts
│   │   ├── doc-link.ts
│   │   ├── code-embed.ts
│   │   ├── callout.ts
│   │   ├── extraction-block.ts
│   │   └── drag-handle.ts
│   ├── hooks/
│   │   ├── useAutoSave.ts
│   │   ├── useOutline.ts
│   │   ├── useImageUpload.ts
│   │   └── useDocLinks.ts
│   └── utils/
│       ├── markdown-serializer.ts
│       ├── markdown-parser.ts
│       └── tiptap-config.ts
│
├── doc-links/                       # 双链系统
│   ├── BacklinksPanel.tsx           # 反向链接面板
│   ├── DocLinkSearch.tsx            # [[ 搜索弹窗
│   ├── DocLinkPreview.tsx           # 悬停预览卡片
│   ├── DocGraphView.tsx             # 文档关系图谱 (G6)
│   └── UnlinkedMentions.tsx         # 未链接提及
│
├── extraction-viewer/               # 提取结果可视化
│   ├── ExtractionPanel.tsx          # 提取主面板（侧边栏 Tab）
│   ├── StructureView.tsx            # 结构提取——可编辑结构树
│   ├── FormatRulesView.tsx          # 格式提取——规则卡片组
│   ├── ReasoningFlowView.tsx        # 思路提取——流程图+大纲
│   ├── DiffCompareView.tsx          # 逐段对比视图
│   ├── PromptPreview.tsx            # Prompt 注入预览
│   └── ExtractionSaveDialog.tsx     # 保存为模板版本对话框
│
└── codeset-context/                 # 代码集关联
    ├── CodesetPanel.tsx             # 代码集关联面板
    ├── CodesetSelector.tsx          # 代码集选择器
    ├── CodeEmbedDialog.tsx          # 代码嵌入选择器
    └── SymbolSearch.tsx             # 代码符号搜索
```

---

## 十、变更点清单

| 类别 | 文件/目录 | 变更类型 | 说明 |
|------|-----------|----------|------|
| **前端-废弃** | `doc-templates/[templateId]/page.tsx` 中 textarea 逻辑 | **删除** | 旧编辑器完全废弃 |
| **前端-新增** | `components/doc-editor/` | 新增 | ~20 个组件/扩展/工具 |
| **前端-新增** | `components/doc-links/` | 新增 | 5 个双链组件 |
| **前端-新增** | `components/extraction-viewer/` | 新增 | 7 个提取可视化组件 |
| **前端-新增** | `components/codeset-context/` | 新增 | 4 个代码集关联组件 |
| **前端-重写** | `doc-templates/[templateId]/page.tsx` | 重写 | Block Editor 布局 |
| **前端-修改** | `doc-templates/page.tsx` | 修改 | 列表页增加双链计数、图谱入口 |
| **前端-修改** | `lib/api.ts` | 扩展 | 大量新增 API 类型和调用函数 |
| **前端-修改** | `package.json` | 修改 | 新增 Tiptap 全套依赖 |
| **后端-新增** | `internal/models/document_link.go` | 新增 | 双链模型 |
| **后端-新增** | `internal/models/template_extraction.go` | 新增 | 提取模型 |
| **后端-修改** | `internal/models/template_version.go` | 修改 | 新增 content_json 字段 |
| **后端-修改** | `internal/models/codeset_template.go` | 修改 | 扩展关联元信息 |
| **后端-新增** | `pkg/api/doclink/` | 新增 | 双链 Handler + Service |
| **后端-新增** | `pkg/api/extraction/` | 新增 | 提取 Handler + Service |
| **后端-新增** | `pkg/api/context/` | 新增 | 代码集上下文 Handler + Service |
| **后端-修改** | `pkg/api/template/handler.go` | 扩展 | 图片上传 |
| **后端-修改** | `pkg/api/router.go` | 扩展 | 注册新路由 |
| **后端-修改** | `pkg/generation/prompt.go` | 修改 | 提取结果注入 Prompt |
| **数据库** | 迁移脚本 | 新增 | 4 项迁移（见第七章） |

---

## 十一、实施分期

### Phase 1：Tiptap Block Editor 核心（4-5 天）

**目标**：替换旧编辑器，实现 Notion 级基础编辑体验

1. 安装 Tiptap 全套依赖
2. 实现 TiptapEditor 核心封装 + 扩展集合配置
3. 实现 SlashCommand（/ 命令面板）
4. 实现 BubbleToolbar（浮动工具栏）
5. 实现 DragHandle（拖拽排序）
6. 实现内置 Block：CodeBlock、ImageBlock、TableBlock、CalloutBlock
7. 实现 OutlinePanel（大纲导航）
8. 实现 StatusBar（字数统计、保存状态）
9. 实现 useAutoSave（自动保存）
10. 实现 markdown-serializer / markdown-parser（Markdown 互转）
11. 实现图片上传（前端 + 后端端点）
12. 重写模板详情页布局
13. **删除旧 textarea 编辑器代码**
14. 数据库迁移：TemplateVersion 新增 content_json 字段 + 数据迁移

### Phase 2：双链知识网络（3-4 天）

**目标**：实现 SiYuan/Obsidian 级双链体验

1. 数据库迁移：创建 document_links 表
2. 后端 doclink Service（解析、同步、查询）
3. 后端 doclink Handler + 路由注册
4. 前端 DocLink Tiptap 扩展（`[[` 输入规则 + 渲染）
5. DocLinkSearch 搜索弹窗
6. DocLinkPreview 悬停预览卡片
7. BacklinksPanel 反向链接面板
8. UnlinkedMentions 未链接提及
9. DocGraphView 文档关系图谱（G6）
10. 模板列表页增加链接计数展示

### Phase 3：代码集深度关联（2-3 天）

**目标**：文档与代码集打通

1. 数据库迁移：CodesetTemplate 扩展字段
2. 后端 context Service（上下文摘要、符号搜索、代码片段）
3. 后端 context Handler + 路由注册
4. 前端 CodeEmbed Tiptap 扩展
5. CodesetPanel 关联面板
6. CodeEmbedDialog 代码嵌入选择器
7. SymbolSearch 代码符号搜索

### Phase 4：LLM 模板提取可视化（4-5 天）

**目标**：三种提取维度全面可视化可编辑

1. 数据库迁移：创建 template_extractions 表
2. 后端 extraction Service（LLM 调用 + 结果解析）
3. 提取 Prompt 模板设计与调试
4. 后端 SSE 流式返回
5. 前端 StructureView（结构提取可视化——可编辑结构树）
6. 前端 FormatRulesView（格式提取可视化——规则卡片组）
7. 前端 ReasoningFlowView（思路提取可视化——流程图+大纲）
8. 前端 DiffCompareView（逐段对比视图）
9. 前端 PromptPreview（Prompt 注入预览）
10. ExtractionSaveDialog（保存为模板版本）
11. Prompt 构建增强（提取结果注入生成流程）

### Phase 5：集成与打磨（2-3 天）

1. 端到端流程测试
2. 性能优化（Tiptap 懒加载、大文档虚拟渲染）
3. 现有数据迁移验证
4. 边界情况处理
5. 回归测试

---

## 十二、回滚方案

1. **前端**：旧编辑器代码在废弃时通过 Git 历史保留，紧急情况可 revert 到旧 commit
2. **后端**：新增的表和字段通过 down migration 回滚
3. **数据**：content_json 为新增字段，template_body 保留不变，回滚不影响现有数据
4. **依赖**：Tiptap 依赖通过 package.json 管理，回滚时移除即可

---

## 十三、验证方案

| 验证项 | 方法 | 通过标准 |
|--------|------|----------|
| Block 编辑 | 手动测试所有 Block 类型 | Slash Command 可插入所有类型 Block，拖拽排序正常 |
| 浮动工具栏 | 选中文本测试 | 所有格式按钮正确应用样式 |
| 双链创建 | 输入 `[[` 测试 | 搜索弹窗正确弹出，选择后链接正确建立 |
| 反向链接 | 创建多个互相引用的文档 | 反向链接面板正确展示，计数正确 |
| 文档关系图谱 | 多文档关联场景 | G6 图谱正确渲染节点和边，交互正常 |
| 代码嵌入 | 从关联代码集嵌入代码 | 代码正确渲染，行号和高亮正确 |
| 结构提取 | 提取一篇完整文档 | 结构树正确展示，每个节点可编辑 |
| 格式提取 | 提取一篇完整文档 | 规则卡片正确展示，每条可编辑 |
| 思路提取 | 提取一篇完整文档 | 流程图正确渲染，每步可编辑 |
| 逐段对比 | 提取后切换对比模式 | 左右对应关系正确，差异高亮 |
| Prompt 预览 | 查看提取结果的注入预览 | 三个注入位置的预览内容正确 |
| Markdown 导入 | 导入现有 Markdown 文本 | Block 结构正确，格式保留 |
| Markdown 导出 | 从 Block Editor 导出 | Markdown 格式正确，双链序列化为 `[[]]` |
| 自动保存 | 编辑后等待 | 状态栏正确显示保存状态 |
| 性能 | 50KB 文档、100+ Block | 编辑操作无卡顿（< 100ms 响应） |
| 数据迁移 | 现有模板数据加载 | 旧 Markdown 数据正确转换为 Block 格式 |
