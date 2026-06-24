# 方案设计

## 文档信息

- Task ID: 202605221327-space-module-redesign
- 日期: 2026-05-22
- 设计主题: 重新设计项目 Space 模块（多类型产物空间 + 编辑/预览能力 + UI 升级）
- UI 设计来源: agy（产物见 `_agy-ui-proposal.md`、`_agy-ui-mockup.png`）
- 评审: codex（`gpt-5.3-codex-spark` 之上层评审，结论见第十二章）

## 一、设计原则

1. Space 是项目级「知识资产空间」，承载多类型产物，不替代源码浏览器。
2. 复用优先：drawio / excalidraw / d2 / Monaco / Markdown 渲染必须复用 `draw`、`doc-collection` 既有实现。
3. 组件化：废弃单文件巨石，拆成可维护的 Space 专属组件树。
4. `profile-card.md` 一等文件语义不变，Overview 读取链路不受影响。
5. 安全可回滚：文件管理（删除/重命名/移动）属高风险接口，必须有保护与回滚。
6. 后端改动最小必要：只扩展文件类型识别与文件管理路由，不引入对象存储实现。
7. 渐进交付：先骨架可用，再 Obsidian 增强，再文件管理与体验打磨。

## 二、候选方案对比

| 方案 | 说明 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A. 单文件增量打补丁 | 在现有 `space/page.tsx` 上加 `if` 分支接入新类型 | 改动面小 | 387 行单文件再塞 7 类编辑器 + 三栏 + 标签会变成不可维护巨石；UI 无法真正升级 | 不采用 |
| B. 前端组件化重写 + 后端最小扩展 | 前端重写为「三栏 + 组件化 + 复用 draw 引擎」，后端扩展 `file_kind` 与文件管理路由 | 可维护、可复用、满足全部需求 | 工作量大 | **采用** |
| C. 并入 draw / 复用 diagram_sets 存储 | 把 Space 文件存进 `diagram_sets` | 图表能力天然复用 | Space 是项目级多类型文件空间（目录树 + 版本 + profile-card 一等语义），与「用户图集」语义不匹配，会破坏 profile-card pipeline | 不采用 |
| D. 引入第三方文件管理/CMS 组件库整体替换 | 用现成 file-manager UI 库 | 快 | 与现有 shadcn 设计系统、API、权限模型不契合，重依赖 | 不采用 |

最终采用 **方案 B**：前端组件化重写、复用 draw/doc-collection 资产、后端做最小必要扩展。

## 三、最终架构

### 3.1 前端组件树

废弃现有单文件 `space/page.tsx`，重组为：

```text
space/
  page.tsx                       仅渲染 <SpaceShell projectId={id} />
  _components/
    SpaceShell.tsx               三栏布局编排 + 选中文件/标签状态
    sidebar/
      SpaceSidebar.tsx           左栏容器（标题 + 工具按钮 + 树）
      SpaceTree.tsx              递归文件树（右键菜单 / 内联重命名 / 拖拽）
      SpaceTreeNode.tsx          单节点
    workspace/
      SpaceTabs.tsx              多标签管理（Phase 3）
      SpaceToolbar.tsx           文件子工具栏（面包屑 / 模式切换 / 操作组）
      SpaceEditorHost.tsx        按 file_kind 路由到具体编辑器
    editors/
      MarkdownEditor.tsx         三模式：双栏 / Live Preview / 阅读
      CsvEditor.tsx              双模式：原生文本 / 可编辑表格
      DiagramEditor.tsx          drawio / excalidraw / d2，复用 draw 引擎
      ImageViewer.tsx            svg / png / jpg，缩放/平移/棋盘格
    outline/
      SpaceOutline.tsx           右栏大纲（Markdown 标题树 / CSV 列）
    states/
      SpaceEmptyState.tsx        空状态
      SpaceSkeleton.tsx          加载骨架屏
      SpaceConflictBanner.tsx    乐观锁冲突提示
  _hooks/
    useSpaceTree.ts              文件树查询
    useSpaceFile.ts              内容读取 + 自动保存 + 乐观锁冲突
    useSpaceTabs.ts              标签状态（Phase 3）
  _lib/
    csv.ts                       CSV 解析 / 序列化 / 编辑模型
    file-kind.ts                 file_kind → 编辑器/图标/能力映射
    diagram-adapter.ts           Space 文件内容 ↔ draw 引擎 source 适配
```

### 3.2 后端变更

```text
internal/models/project_space.go   新增 file_kind 常量 drawio / excalidraw / d2
pkg/api/space/service.go           inferFileKind 扩展；uploadContentForKind 扩展；
                                   新增 DeleteItem / RenameItem
pkg/api/space/handler.go           新增 DELETE /items、POST /items/rename 路由
pkg/api/space/dto.go               新增 RenameItemRequest
web/app/src/lib/api.ts             SpaceNode.file_kind 扩展；新增 api.space.delete /
                                   rename / mkdir
```

### 3.3 复用关系总览

| 能力 | 复用来源 | 说明 |
| --- | --- | --- |
| Monaco 源码编辑 | `draw/components/CodeEditorPanel.tsx` | Markdown 双栏源码栏、d2 源码栏、CSV 文本模式 |
| Markdown 渲染 | `doc-collection/MarkdownView.tsx` | 双栏预览、阅读模式；已含 wikilink/标签/callout/内嵌图 |
| 文档大纲 | `doc-collection/markdown-headings.ts` | 右栏 Outline 的标题抽取 |
| drawio 画布 | `draw/components/canvas/DrawIoCanvas.tsx` | drawio 文件编辑 |
| excalidraw 画布 | `draw/components/canvas/ExcalidrawCanvas.tsx` | excalidraw 文件编辑 |
| d2/graphviz 预览 | `draw/components/PreviewPanel.tsx` + `GraphRenderer` | d2、graphviz 渲染 |
| 引擎适配器 | `draw/lib/engines/*` | d2 / drawio / excalidraw 适配器 |
| 基础 UI | `components/ui/*` | button / dialog / tabs / dropdown 等 |

## 四、UI 设计（整合 agy 方案）

UI 视觉与交互设计由 agy 产出，完整方案见 `_agy-ui-proposal.md`，高保真效果图见 `_agy-ui-mockup.png`。本节摘录并裁剪为本仓库可落地的部分，明确「采纳 / 调整 / 后置」。

### 4.1 整体布局：三栏流式

```text
+--------------------------------------------------------------------------+
| 项目子导航：CODESET gin | ... | Space(Active) | ...                       |
+--------------+--------------------------------------------+--------------+
| SPACE        | 工作区                                     | 大纲         |
| 侧栏 260px   | +----------------------------------------+ | 240px        |
| 可拖拽       | | 标签栏：overview.md ×  data.csv  ...    | | 可折叠       |
| 200-400px    | +----------------------------------------+ | 默认收起     |
| 可折叠 48px  | | 子工具栏：面包屑 | 模式切换 | 操作组    | |              |
|              | +----------------------------------------+ | - 标题 1     |
| 搜索框       | |                                        | |   - 标题 2   |
| [新建文件]   | |          编辑器 / 预览区                | |              |
| [新建目录]   | |                                        | |              |
| 文件树       | +----------------------------------------+ |              |
|              | | 状态条：保存态 | 编码 | 类型 | 字数    | |              |
+--------------+--------------------------------------------+--------------+
```

- 左栏 Space 侧栏：固定 260px，可拖拽 200-400px，可一键折叠为 48px 图标态。
- 中栏工作区：弹性拉伸，顶部标签栏（Phase 3 引入）+ 子工具栏 + 编辑区 + 底部状态条。
- 右栏大纲：固定 240px，仅 Markdown / CSV 等支持大纲的文件可手动开启，默认收起。

### 4.2 视觉风格

- 沿用项目现有 Tailwind + shadcn 语义 token（`background` / `foreground` / `muted` / `border` / `primary` 等），与 9c15591 已确立的「暗色精致风」一致。
- 不新增 agy 提议的自定义色值 token；以项目现有主题变量为准（避免与既有暗色主题冲突，详见第十二章评审）。
- 交互层（工具栏、标签栏）可用 `backdrop-blur` 玻璃态、`border-border/60` 细线，属纯样式增强。
- 深浅色主题均沿用项目全局 `theme` 机制，不单独实现。

### 4.3 采纳清单

| agy 提议 | 处理 | 阶段 |
| --- | --- | --- |
| 三栏布局（树 / 工作区 / 大纲） | 采纳 | Phase 1 |
| 子工具栏 + 面包屑 + 模式切换胶囊 | 采纳 | Phase 1 |
| 空状态 / 骨架屏 / 错误态设计 | 采纳 | Phase 1-3 |
| 文件树右键菜单 / 内联重命名 | 采纳 | Phase 3 |
| 文件树拖拽整理（DnD） | 采纳（移动靠 rename 接口） | Phase 3 |
| 多标签页（WorkspaceTabs） | 采纳，但保留 URL `?path=` 为活动标签事实源 | Phase 3 |
| Markdown 三模式 | 采纳 | Phase 1（双栏/阅读）+ Phase 2（Live） |
| CSV 双模式 + 可编辑网格 | 采纳 | Phase 1 |
| 图像棋盘格背景 + 缩放平移 | 采纳 | Phase 1 |
| Zen 全屏聚焦模式 | 采纳为低优先 | Phase 3 |
| 版本冲突自动转「双栏对比」 | 后置：Phase 1 先做冲突横幅提示，对比视图列入后续待办 | 后续 |
| 自定义配色 token（极光紫等） | 不采纳，沿用项目现有主题 token | — |

## 五、各文件类型编辑器形态

### 5.1 Markdown（.md / .markdown）—— 三模式

子工具栏中部为药丸式三段切换：`双栏` / `Live` / `阅读`。

- **双栏模式**：左 Monaco 源码栏（复用 `CodeEditorPanel`，`monacoLanguage='markdown'`），右 `MarkdownView`（`theme='things'`，已含 wikilink/标签/callout/内嵌 mermaid·graphviz·d2）。两栏按视口内 Heading 做比例滚动同步。
- **阅读模式**：仅 `MarkdownView`，居中收窄排版，隐藏源码栏；右栏大纲与正文双向滚动联动。
- **Live Preview 模式（所见即所得）**：选型见 5.1.1。

#### 5.1.1 Live Preview 选型（codex 评审后修订）

> codex 评审【阻塞】#1 指出：现有 `PlateEditor.tsx` 保存走 `valueToPlainText`（第 211-226 行），
> 会丢失标题/列表/粗体/代码块等 Markdown 语义——它**不是** md 双向转换齐全的实现，不能直接复用。已核实属实。

| 选型 | 说明 | 优点 | 缺点 |
| --- | --- | --- | --- |
| Plate + `plate-markdown` 可靠序列化 | 新建 Space 专用 Plate 配置，保存走 `@udecode/plate-markdown` 的 `MarkdownPlugin` 序列化 API（**不复用** `PlateEditor.tsx` 的 `valueToPlainText`） | 零新增依赖、复用 Plate 引擎 | 块级 WYSIWYG，非 Obsidian「光标行解构」手感；需验证往返保真度 |
| CodeMirror 6 + 行内装饰 | 新增 CM6 依赖实现「光标离行渲染、入行显源码」 | 最贴近 Obsidian Live Preview | 新增重依赖、与「复用优先」约束冲突、工程量与风险高 |

**修订后决策**：

1. Live Preview 采用 **Plate + `plate-markdown` 的 `MarkdownPlugin` 序列化**，新建 Space 专用 Plate 配置，**禁止复用 `PlateEditor.tsx` 的 `valueToPlainText` 有损保存路径**。
2. 实施时必须先补 **Markdown 往返 golden test**（源码 → Plate → 源码），断言关键语义不丢：标题、列表、粗体、斜体、代码块、链接、表格、wikilink。
3. **保真度门槛**：若往返 golden test 无法让关键语义稳定保真，Live Preview **降级为实验功能**（标注 beta、不作为 Phase 2 硬交付）；双栏与阅读两模式不依赖 Plate，照常交付不受影响。

### 5.2 CSV（.csv）—— 双模式

子工具栏切换 `文本` / `表格`。

- **文本模式**：Monaco（`monacoLanguage='plaintext'` 或轻量 csv 着色），对 `,` `;` `"` 做灰度区分。
- **表格模式**：自研轻量 `DataGrid`（项目无网格库，避免新增重依赖；现有只读 `CsvPreview` 作为起点扩展为可编辑）：
  - 单元格双击进入编辑，`Tab` 右移、`Enter` 提交并下移；
  - 行操作：新增行 / 删除选中行 / 右键「上方/下方插入行」；
  - 列操作：右键「删除此列」；数值列自动右对齐；
  - 表格模型与文本模型双向同步，`_lib/csv.ts` 统一解析/序列化（处理引号转义、CRLF）。
- 大文件（行数过多）表格模式做虚拟滚动或分页（沿用现有 200 行截断思路并提示）。

### 5.3 drawio（.drawio）/ excalidraw（.excalidraw）/ d2（.d2）

统一由 `DiagramEditor.tsx` 承载，`_lib/diagram-adapter.ts` 做「Space 文件内容字符串 ↔ draw 引擎」适配。

- **drawio**：内容为 drawio XML。复用 `DrawIoCanvas`（`initialData = xml`，`onChange → { xml }`）。`onChange` 防抖后写回 Space 文件（`updateContent`）。
- **excalidraw**：内容为 excalidraw JSON。复用 `ExcalidrawCanvas` + `excalidraw-serde`（`deserialize` 得 `initialData`，`onChange → serialize` 回 JSON 文本）。
- **d2**：内容为 d2 源码。左 Monaco 源码栏（复用 `CodeEditorPanel`，`monacoLanguage='d2'`）+ 右 `PreviewPanel`（d2 适配器 `renderClient` 客户端渲染），保存时热重载。
- 三者共用顶部磨砂悬浮工具箱：源码/画布切换（drawio/excalidraw 也可看 XML/JSON 源码）、缩放、导出（复用 `ExportMenu`）。
- 持久化只用 Space 的 `updateContent`，不接触 draw 的 `diagram_sets`。

#### 5.3.1 画布适配层细则（codex【建议】#6）

`_lib/diagram-adapter.ts` 与 `DiagramEditor.tsx` 必须处理以下复用边界：

- **切换文件 remount**：`DrawIoCanvas` 仅在 iframe `init` 时读一次 initial XML，`ExcalidrawCanvas` 有尺寸稳定/remount/浅色主题等特殊处理。切换 Space 文件时必须以 `key={itemId}` 强制 remount，避免旧文件内容残留。
- **autosave 防环路**：画布 `onChange` → 防抖 → `updateContent`；写回成功后不得再把同内容推回画布。沿用 `lastAppliedSourceRef` 思路，内容相等则跳过。
- **空文件默认模板**：新建的 `.drawio` / `.excalidraw` / `.d2` 内容为空串，需注入各引擎适配器的 `defaultSource`，避免画布加载空串报错。
- **非法内容降级**：drawio XML / excalidraw JSON 解析失败时不崩页，显示「文件内容损坏，可切到源码模式修复」错误态（沿用 `PreviewPanel` 错误态样式）。
- **大文件**：超过 inline 上限的画布文件，保存返回明确错误；编辑器提示用户精简或拆分。

### 5.4 graphviz（.dot / .gv）

保留现有 `graphviz` kind，预览由 `GraphRenderer engine="graphviz"` 或 `PreviewPanel` 承载，源码由 Monaco 编辑。与 d2 形态一致。

### 5.5 图像（.svg / .png / .jpg / .jpeg）

`ImageViewer.tsx`，预览为主：

- 棋盘格透明背景；
- 滚轮以光标为中心缩放、拖拽平移、双击 fit（可直接复用 `PreviewPanel` 的 viewport 逻辑）；
- SVG 额外支持「查看源码」（SVG 是文本，可走 Monaco 只读/可编辑）；
- 位图不可编辑，仅替换（重新上传同名文件）。

## 六、后端变更点清单

### 6.1 file_kind 常量（`internal/models/project_space.go`）

新增：

```go
SpaceFileKindDrawio     = "drawio"
SpaceFileKindExcalidraw = "excalidraw"
SpaceFileKindD2         = "d2"
```

`file_kind` 为 `varchar(32)` 字符串列，新增取值**不需要数据库 schema 迁移**。

### 6.2 inferFileKind（`pkg/api/space/service.go`）

新增扩展名分支：

| 扩展名 | file_kind | mime |
| --- | --- | --- |
| `.drawio` | `drawio` | `application/xml; charset=utf-8` |
| `.excalidraw` | `excalidraw` | `application/json; charset=utf-8` |
| `.d2` | `d2` | `text/plain; charset=utf-8` |

### 6.3 uploadContentForKind（`pkg/api/space/service.go`）

把 `drawio` / `excalidraw` / `d2` 纳入 UTF-8 文本分支（与 markdown/csv/graphviz/svg 同处理），保持 `encoding='utf-8'`、inline 存储。

### 6.4 新增文件管理路由（`handler.go`，codex 评审后修订）

```text
DELETE /projects/:id/space/items?path=<urlencoded-path>   删除文件或目录
POST   /projects/:id/space/items/rename                   重命名 / 移动
```

- 新建目录：现有 `POST /items`（`item_type=directory`）已支持，前端补入口即可，无需新路由。

**`DeleteItem`（codex【阻塞】#3、#5）**：

- 路径经 URL 解码 + `cleanSpacePath` 校验，长度上限沿用 2048。
- **子树系统文件保护**：删除目录前先锁定整棵子树，若任一后代 `profile_role != ''` 或 `profile_group_id` 非空，整体拒绝（返回 `403 space_protected_item`）。
- **乐观锁**：请求体可带 `expected_revision_id`（文件）；与当前不一致返回 `409 space_conflict`，防止「旧视图删除新内容」。
- 单事务内递归软删除子树所有 item 及其 revision。

**`RenameItem`（codex【阻塞】#3、#4、#5、【建议】#9）**：

- `dto.go` 新增 `RenameItemRequest`：

```go
type RenameItemRequest struct {
    FromPath           string  `json:"from_path" binding:"required,min=1,max=2048"`
    ToPath             string  `json:"to_path" binding:"required,min=1,max=2048"`
    ExpectedRevisionID *string `json:"expected_revision_id" binding:"omitempty,uuid"`
    Overwrite          bool    `json:"overwrite"`
    DryRun             bool    `json:"dry_run"`
}
```

- `from_path` / `to_path` 均过 `cleanSpacePath`；`to_path` 已存在且 `overwrite=false` → `409 space_target_exists`。
- **子树系统文件保护**：同 `DeleteItem`，移动/重命名含系统文件的子树整体拒绝。
- **一致性级联（codex#4）**：目录 rename 时，在单事务 + 行锁内同步更新自身与所有后代的 `path`、`name`、`parent_id`、`updated_by`、`updated_at`；不得只改 `path`。
- **乐观锁**：`expected_revision_id` 与当前不一致 → `409 space_conflict`。
- `dry_run=true` 时只校验不落库，返回将受影响的子项数量，供前端预检。
- 全部写操作沿用「仅项目 owner 可写」鉴权。
- 统一错误码：`space_protected_item` / `space_conflict` / `space_target_exists` / `space_not_found` / `space_invalid_path`。

### 6.5 inline 容量

drawio XML / excalidraw JSON 可能偏大。Phase 1 沿用 `maxInlineSpaceBytes = 1MB` 与 `maxSpaceUploadBytes = 5MB`，超限给明确错误提示。是否上调或落对象存储列入后续待办（见第十一章）。

### 6.6 软删除与唯一索引迁移（codex【阻塞】#2）

现有 `(project_id, path)` 唯一索引 `idx_project_space_items_project_path` **不含 `deleted_at`**。已核实：GORM 软删除后该行仍占用索引，导致「软删除后同路径重新创建」被唯一约束挡住——当前因为没有删除功能尚未暴露，一旦加入删除即会出问题。

**决策：保留软删除，改为部分唯一索引（partial unique index）。**

- 新增数据库迁移：删除原唯一索引，重建为
  `CREATE UNIQUE INDEX ... ON project_space_items (project_id, path) WHERE deleted_at IS NULL`。
- 软删除的行不再占用路径，可正常重建同名文件。
- 恢复流程：软删除行保留在表中，运维可清除 `deleted_at` 恢复（须先确认当前路径无活跃同名行）。
- **此迁移使本任务实施阶段定级为 P 级**（数据库结构变更），须附迁移回滚脚本（恢复为普通唯一索引）。

## 七、前端变更点清单

1. 删除现有单文件 `space/page.tsx` 实现，`page.tsx` 改为薄壳渲染 `<SpaceShell>`。
2. 新建 `_components` / `_hooks` / `_lib`（结构见 3.1）。
3. `web/app/src/lib/api.ts`：
   - `SpaceNode.file_kind` / `SpaceItem.file_kind` 联合类型新增 `'drawio' | 'excalidraw' | 'd2'`；
   - `api.space` 新增 `delete(projectId, path)`、`rename(projectId, fromPath, toPath)`、`mkdir(projectId, path)`；
   - 上传 `accept` 列表新增 `.drawio,.excalidraw,.d2`。
4. 复用 draw 组件时按 3.3 引用，不复制代码。
5. i18n：新增文案走现有 `useI18n`。

## 八、API / 数据结构变更

| 变更 | 类型 | 兼容性 |
| --- | --- | --- |
| `file_kind` 新增 `drawio/excalidraw/d2` | 枚举取值扩展 | 向后兼容，旧值不受影响，无 schema 迁移 |
| `DELETE /space/items` | 新增接口 | 纯新增 |
| `POST /space/items/rename` | 新增接口 | 纯新增 |
| `RenameItemRequest` DTO | 新增 | 纯新增 |
| `idx_project_space_items_project_path` 改部分唯一索引 | 数据库结构变更 | 需迁移 + 回滚脚本，定级 P |
| 前端 `SpaceNode.file_kind` 联合类型 | 类型扩展 | 向后兼容 |

属公共接口变更：实施阶段按 **P 级**处理，需附风险评估、回滚、灰度与监控观察点。

## 九、兼容性影响

- 既有 Space 文件（markdown / csv / graphviz / image / svg）继续可读可编辑。
- `profile-card.md` / `profile-card.en.md` 继续由 Markdown 编辑器承载；其 `profile_role` 受删除/重命名保护。
- Overview 页读取 profile-card 链路（`GET /space/profile-card`）完全不变。
- profile-card 自动生成 pipeline 不受影响（仍写 `project_space_items`）。
- draw 模块功能与路由不受影响（仅被引用，不被修改）。

## 十、回滚方案

- 后端：新增 file_kind 取值与路由均为**纯增量**，回滚 = `git revert` 对应提交；无 schema 迁移，无数据回滚。
- 前端：`space` 路由为自包含页面，回滚 = `git revert` 前端提交即恢复旧 Space 页。
- 文件管理（删除）为破坏性操作：删除走软删除（`gorm.DeletedAt` 已存在），可在数据库层恢复；UI 删除前二次确认。
- 实施在独立 worktree 分支，main 分支目录不受影响，合并前可整体放弃。

## 十一、验证方案

实施完成后必须执行（写入 `04-verification.md`）：

1. 构建：`go build ./...`、`web/app` 的 `npm run build` + `lint` + `tsc`。
2. 后端测试（codex【建议】#10）：
   - `inferFileKind` 新扩展名识别；
   - `DeleteItem` / `RenameItem` 目录递归与级联；
   - 子树系统文件保护（含 `profile-card.md` 位于子目录的情况）；
   - 乐观锁冲突（并发删除/重命名返回 409）；
   - 软删除后同名文件可重新创建（验证部分唯一索引迁移生效）；
   - Markdown 往返 golden test（Plate 序列化保真度，见 5.1.1）；
   - drawio / excalidraw 空内容、非法内容、超 inline 上限的处理。
3. 症状级验证（对照需求逐项，必须真实操作，不以 build 通过代替）：
   - 打开 `http://192.168.67.3:3000/codesets/<gin-id>/space`；
   - 上传并编辑 `.drawio` / `.excalidraw` / `.d2` 各一份，确认画布/源码可编辑、保存生效；
   - Markdown 切换双栏 / Live / 阅读三模式，确认 wikilink、标签、内嵌图渲染；
   - CSV 切换文本 / 表格模式，确认单元格编辑、行列增删、双向同步；
   - SVG / PNG / JPG 预览缩放平移；
   - 新建/删除/重命名/移动文件与目录，确认 `profile-card.md` 受保护。
4. 回归：Overview 页 profile-card 正常渲染。

## 十二、codex 评审结论

codex（`gpt-5.5`，read-only 沙箱）评审原文存档于 `_codex-review-raw.md`，逐条处理见 `06-review-feedback.md`。

codex 总体判断：技术路线「Space 持久化 + 复用 draw/doc-collection 前端能力」正确，但初版方案在破坏性文件管理、Markdown Live Preview、画布适配上存在阻塞级空洞，**不建议直接进入实施，需先修订设计**。

评审共 10 条（5 阻塞 + 5 建议），**经逐条核实评估，全部合理、全部采纳**，已据此修订本文档：

| # | 严重度 | 问题 | 本文档修订 |
| --- | --- | --- | --- |
| 1 | 阻塞 | Plate 现有实现保存有损（`valueToPlainText` 丢语义） | 5.1.1 改为强制用 `plate-markdown` 序列化 + 往返 golden test + 保真度门槛降级条款 |
| 2 | 阻塞 | 软删除被唯一索引挡住重建 | 新增 6.6 部分唯一索引迁移，实施定级 P |
| 3 | 阻塞 | 目录删除/移动绕过单文件保护 | 6.4 改为整棵子树系统文件保护 |
| 4 | 阻塞 | rename 未级联 `parent_id` / `name` | 6.4 改为事务 + 行锁级联更新 path/name/parent_id |
| 5 | 阻塞 | 删除/重命名缺乐观锁 | 6.4 增 `expected_revision_id` + 409 冲突 |
| 6 | 建议 | 画布适配复杂度被低估 | 新增 5.3.1 画布适配层细则 |
| 7 | 建议 | Phase 1 范围过大 | 13 章拆出 Phase 1.5，缩小 Phase 1 |
| 8 | 建议 | SVG / diagram XSS 未提 | 新增 15 章安全性设计 |
| 9 | 建议 | rename / delete DTO 不够严格 | 6.4 补全 DTO（overwrite / dry_run / 错误码） |
| 10 | 建议 | 测试策略不可执行 | 11 章扩展为可执行测试清单 |

结论：本文档经上述修订后，设计已收敛，可进入实施。

## 十三、分阶段实施计划（交 codex `gpt-5.3-codex-spark` 执行）

实施在独立 worktree 分支进行，**不影响 main 分支目录**。

- **Phase 1 — 骨架可用（缩小范围，codex【建议】#7）**
  - 后端：`file_kind` 扩展、`inferFileKind` / `uploadContentForKind` 扩展。
  - 前端：三栏布局壳、文件树（只读 + 选中）、`SpaceEditorHost` 路由、
    Markdown 双栏/阅读、CSV 文本模式、d2 源码 + 预览、图像查看器。
  - 验收：md / csv（文本）/ d2 / 图像可打开、编辑、保存；上传不再拒绝新类型。
- **Phase 1.5 — 画布与表格**
  - drawio / excalidraw 画布接入（含 5.3.1 适配层细则）。
  - CSV 可编辑表格模式。
- **Phase 2 — Obsidian 增强**
  - Markdown Live Preview（Plate + `plate-markdown` 序列化 + 往返 golden test）。
  - 右栏大纲、滚动同步、内嵌图与 callout 打磨。
- **Phase 3 — 文件管理与体验（P 级）**
  - 后端：部分唯一索引迁移、`DELETE /items`、`POST /items/rename`（含子树保护、乐观锁、级联）。
  - 前端：右键菜单、内联重命名、拖拽移动、多标签、空/载/错状态、Zen 模式。
- **后续待办**：版本冲突双栏对比视图、inline 容量上调或对象存储、Obsidian 式 CM6 行内 Live Preview。

## 十四、风险与缓解

| 风险 | 缓解 |
| --- | --- |
| 后端不识别新类型导致上传被拒 | Phase 1 首先打通 `inferFileKind`，作为最前置项 |
| draw 画布双向绑定复用到 Space 持久化模型出错 | `diagram-adapter.ts` 单独适配层，防环路沿用 `lastAppliedSourceRef` 思路；先单类型联调 |
| drawio 依赖外部 `embed.diagrams.net`，内网不可用 | 文档标注；预览失败给降级提示（沿用 PreviewPanel 错误态） |
| Live Preview 工程量大 | 用 Plate 复用，Phase 2 单独交付，不阻塞 Phase 1 |
| CSV 表格/文本双向同步引号转义、大文件性能 | `_lib/csv.ts` 统一 serde + 单测；大文件虚拟滚动/分页 |
| 文件管理破坏性操作 | 软删除 + 二次确认 + 系统文件保护；按 P 级附回滚与监控 |
| inline 1MB 上限对复杂图偏紧 | Phase 1 给明确超限提示；上调/对象存储列后续待办 |
| 用户上传 SVG / 图表渲染 XSS | 见第十五章安全性设计 |

## 十五、安全性设计（codex【建议】#8）

Space 允许用户上传/编辑 SVG 与各类图表源码，渲染时会把 SVG 注入 DOM（`PreviewPanel`、`GraphRenderer` 走 `dangerouslySetInnerHTML`），存在 XSS 风险。

- **用户上传的 `.svg` 文件**：本次新增的主要风险面。渲染前用 `DOMPurify`（项目已内置 `dompurify`）以 SVG profile 清洗，移除 `<script>`、事件属性（`onload` 等）、外部引用。
- **图表引擎输出（mermaid / d2 / graphviz）**：源码来自项目 owner 本人，属既有风险面；mermaid 现用 `securityLevel: 'loose'`。本任务沿用既有边界，但建议同样对渲染结果做 `DOMPurify` 清洗，并在 `04-verification.md` 记录该决策。
- **Markdown 内嵌 HTML**：`MarkdownView` 基于 `react-markdown`，默认不渲染裸 HTML，保持默认、不放开。
- **路径安全**：所有文件管理接口的 path 均过 `cleanSpacePath`，已防目录穿越；本任务不放宽该校验。
