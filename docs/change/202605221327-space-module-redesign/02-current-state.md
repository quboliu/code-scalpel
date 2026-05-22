# 现状分析

## 文档信息

- Task ID: 202605221327-space-module-redesign
- 日期: 2026-05-22

## 一、前端现状

### 1.1 入口与文件

- 唯一文件：`web/app/src/app/(dashboard)/codesets/[id]/space/page.tsx`（387 行）。
- 没有 Space 专用组件目录，全部逻辑塞在一个 `page.tsx`。

### 1.2 页面结构

```text
┌──────────────┬──────────────────────────────────┐
│ aside w-72   │ main                             │
│ Space 标题   │ ┌ 顶栏：路径 + 保存按钮          │
│ + 上传/新建MD│ ├ grid xl:2 列                   │
│ + 新建CSV    │ │  ┌ 编辑栏(textarea) ┬ 预览栏  │
│ 文件树       │ │  └──────────────────┴────────  │
└──────────────┴──────────────────────────────────┘
```

- 左侧 `aside`：固定宽 `w-72`，标题 `Space`，三个图标按钮（上传 / 新建 Markdown / 新建 CSV），下方递归 `TreeNode` 文件树。
- 右侧 `main`：顶栏显示当前路径 + 「保存」按钮；下方 `grid grid-cols-1 xl:grid-cols-2` —— 左半是编辑区，右半是预览区。

### 1.3 编辑与预览能力（关键短板）

| 文件类型 | 当前编辑 | 当前预览 |
| --- | --- | --- |
| Markdown | 纯 `<Textarea>`（等宽字体、无高亮、无增强） | `MarkdownView`（已含 Obsidian 渲染） |
| CSV | 纯 `<Textarea>` | `CsvPreview`（内置 `parseCsv`，渲染只读表格，截断 200 行） |
| Graphviz | 纯 `<Textarea>` | `GraphRenderer engine="graphviz"` |
| SVG | 不可编辑 | `<img>` data URI |
| 图片（png/jpg） | 不可编辑 | `<img>` base64 |
| drawio / excalidraw / d2 | **不支持** | **不支持** |

- 只有 `file_kind` 为 `markdown` / `csv` 时 `editable` 为真。
- 编辑器是 `Textarea`，无语法高亮、无行号、无折叠、无 Monaco。
- 「保存」走乐观锁：`updateContent` 带 `base_revision_id`。
- 没有删除、重命名、移动、新建文件夹按钮；新建文件用 `window.prompt`。
- 初次进入默认选中 `profile-card.md` 或第一个文件。

### 1.4 数据流 / 调用链

```text
SpacePage
  ├─ useQuery(['space-tree'])    → api.space.tree(projectId)        → GET  /projects/:id/space/tree
  ├─ useQuery(['space-content']) → api.space.content(projectId,path)→ GET  /projects/:id/space/content?path=
  ├─ createMutation              → api.space.createItem            → POST /projects/:id/space/items
  ├─ uploadMutation              → api.space.upload                → POST /projects/:id/space/upload
  └─ saveMutation                → api.space.updateContent         → PUT  /projects/:id/space/content?path=
```

- 类型定义集中在 `web/app/src/lib/api.ts`（`SpaceNode` / `SpaceItem` / `SpaceContentResponse` 等）。

## 二、后端现状

### 2.1 路由（`pkg/api/space/handler.go`）

```text
GET  /projects/:id/space/tree
GET  /projects/:id/space/content?path=
PUT  /projects/:id/space/content?path=
POST /projects/:id/space/items
POST /projects/:id/space/upload
GET  /projects/:id/space/items/:itemId/revisions
GET  /projects/:id/space/profile-card
GET  /projects/:id/space/profile-card/status
```

- **缺失：DELETE（删除）、PUT/PATCH（重命名 / 移动）、新建目录无独立语义（靠 `ensureParentDirs` 隐式建）。**

### 2.2 文件类型识别（`pkg/api/space/service.go` → `inferFileKind`）

| 扩展名 | file_kind | 是否可上传 |
| --- | --- | --- |
| `.md` / `.markdown` | `markdown` | 是 |
| `.csv` | `csv` | 是 |
| `.dot` / `.gv` | `graphviz` | 是 |
| `.png` | `image` | 是 |
| `.jpg` / `.jpeg` | `image` | 是 |
| `.svg` | `svg` | 是 |
| `.drawio` / `.excalidraw` / `.d2` | `unknown` | **否（upload 拒绝 unknown）** |

- `UploadFile` 对 `kind == unknown` 直接返回 `ErrUnsupportedContent`。
- **这是必须先打通的后端前置项：要支持 drawio / excalidraw / d2，必须扩展 `inferFileKind` 与 `file_kind` 取值。**

### 2.3 数据模型（`internal/models/project_space.go`）

- `ProjectSpaceItem`：文件树节点（文件与目录同表），关键列 `path`（项目内唯一索引）、`item_type`、`file_kind`、`storage_backend`、`current_revision_id`、`source_kind`、`profile_role`、`visibility`。
- `ProjectSpaceRevision`：不可变内容版本，`content_text`（inline 文本）/ `object_key`（对象存储，当前未用）、`encoding`（utf-8 / base64）、`checksum`、`version_no`。
- `ProjectSpaceProfileGroup` / `ProjectSpaceProfileJob`：profile-card 自动生成相关，本任务不动其业务逻辑。
- `file_kind` 是 `varchar(32)` 字符串列，**新增取值无需 schema 迁移**。

### 2.4 存储与限制

- `maxInlineSpaceBytes = 1 MB`（utf-8 文本）。
- `maxSpaceUploadBytes = 5 MB`（上传，base64 图片）。
- 所有内容当前都走 `inline`（`content_text` 存 DB），`object` backend 字段已留但未实现。
- 写操作要求 `project.OwnerID == userID`（仅项目 owner 可写）。

## 三、可复用资产盘点

### 3.1 `draw` 模块（`web/app/src/app/(dashboard)/draw/`）

draw 模块已有一套成熟的「7 引擎」图表编辑体系，是本次复用的核心来源：

- **引擎注册表** `lib/engines/registry.ts`：`mermaid` / `plantuml` / `graphviz` / `d2` / `markmap` / `excalidraw` / `drawio`。
- **引擎适配器** `EngineAdapter`（`lib/engines/types.ts`）：统一接口，含 `monacoLanguage`、`defaultSource`、`renderClient` / `renderServer`、`CanvasComponent`、`serialize` / `deserialize`、`export`、`validate`。
- **Monaco 源码编辑器** `components/CodeEditorPanel.tsx`：动态加载 `@monaco-editor/react`，含 `preloadCodeEditor` 预热、`registerDrawLanguages` 自定义语言。
- **drawio 画布** `components/canvas/DrawIoCanvas.tsx`（90 行）：`embed.diagrams.net` iframe 双向绑定，`{action:'load',xml}` ↔ `autosave/save` 事件，`lastAppliedSourceRef` 防环路。
- **excalidraw 画布** `components/canvas/ExcalidrawCanvas.tsx`（197 行）：`@excalidraw/excalidraw` 0.18 包装，`CanvasImperativeApi.updateFromSource`，serde 在 `excalidraw-serde.ts`。
- **代码型引擎 SVG 预览** `components/PreviewPanel.tsx`（286 行）：无限画布 viewport（缩放 / 平移 / fit），`normalizeSvg`，可承载 d2 / graphviz / mermaid 等。
- **d2 引擎** `lib/engines/d2.ts`：d2lang 适配器。
- **导出** `lib/export.ts` / `components/ExportMenu.tsx`：SVG / PNG / PDF。
- 持久化模型不同：draw 存 `diagram_sets`（图集），Space 存 `project_space_items`。复用时只取「编辑器 / 画布 / 预览组件」，不取 draw 的持久化层——需要一层「Space 文件 ↔ 引擎 source」适配。

### 3.2 `doc-collection` 模块（`web/app/src/components/doc-collection/`）

- **`MarkdownView.tsx`**（已是 Obsidian 风格渲染）：`react-markdown` + `remark-gfm` + 自定义 `remarkObsidianThings`，支持：
  - wikilink `[[ ]]`、`==高亮==`、`#标签`、任务列表勾选态；
  - fenced code block 内嵌 `mermaid` / `graphviz` / `dot` / `d2` / `plantuml` / `markmap` 渲染；
  - heading anchor、`things` 主题、`compact` 紧凑模式。
- **`markdown-headings.ts`**：`createHeadingId`，可用于文档大纲。
- **`MarkdownSourceEditor.tsx`** / **`PlateEditor.tsx`**：已有的 Markdown 源码编辑器与 Plate 富文本编辑器（可作 Live Preview 的参考或基础）。
- **`MarkmapDiagram.tsx`**：Markdown → 思维导图。

### 3.3 其它

- `components/graph-renderer/`：`GraphRenderer`（mermaid / graphviz / d2 / plantuml 统一渲染入口）。
- `components/ui/`：shadcn 风格基础组件（button / dialog / tabs / card / textarea 等）。
- `components/file-browser/monaco-viewer.tsx`：源码浏览器的 Monaco 只读视图，可参考。

## 四、已知问题与差距汇总

1. **后端不识别 drawio / excalidraw / d2**——上传/创建被拒，是头号前置阻塞。
2. **后端无文件管理接口**——不能删除、重命名、移动文件，不能显式建目录。
3. **前端编辑器原始**——Markdown / CSV 仅 `textarea`，无 Monaco、无 Obsidian 编辑体验。
4. **无 drawio / excalidraw / d2 编辑预览**——draw 模块有现成组件但未接入 Space。
5. **CSV 仅只读表格预览**——不支持可编辑表格，文本模式也无增强。
6. **UI 朴素**——单文件、固定布局、缺空/错/载状态设计、缺视觉语言。
7. **复用未发生**——draw 与 doc-collection 的成熟组件没有被 Space 利用。

## 五、可能受影响的上下游

- `profile-card.md`：Space 是其落盘目标，重写编辑器需保证它仍可被正常渲染/编辑；Overview 页读取 profile-card 的逻辑不受影响（仍走 `GET /space/profile-card`）。
- `web/app/src/lib/api.ts`：`SpaceNode` / `SpaceItem` 等类型需随 `file_kind` 扩展与新增路由同步。
- 后端 `file_kind` 取值常量 `internal/models/project_space.go` 需新增 `drawio` / `excalidraw` / `d2`。
- 文件管理（删除/重命名/移动）属公共接口变更，实施时按 P 级处理，需回滚与灰度说明。
