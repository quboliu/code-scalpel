# 02 现状分析

## 1. 当前实现位置

| 页面 | 文件 | 当前形态 |
| --- | --- | --- |
| 图详情/编辑器 | `web/app/src/app/(dashboard)/diagram-sets/[id]/page.tsx` | 客户端详情页，含源码编辑、图预览、参数面板、存档点、添加到 Codeset |
| 文档详情/编辑器 | `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx` | 客户端详情页，owner 可编辑，非 owner 只读；含 markdown 编辑/阅读、标签、AI 建议、右侧功能模块 |
| 分析模板旧入口 | `web/app/src/app/(dashboard)/analysis-templates/page.tsx` | 服务端 `redirect('/skills')`，历史路由兼容页 |
| 文档右侧模块 | `web/app/src/components/doc-collection/DocSideModules.tsx` | 只被文档详情页引用，是该页右侧功能 chrome |

## 2. 关键路径

### 2.1 `diagram-sets/[id]`

- 数据读取：
  - `api.diagramSets.get(diagramSetId)`
  - `api.diagramSets.versions(diagramSetId)`
  - `api.projects.list()`
- 写操作：
  - `api.diagramSets.createVersion(...)` 保存存档。
  - `api.workspace.bindDiagramSet(projectId, diagramSetId)` 添加到 Codeset。
- 核心渲染/编辑：
  - `textarea` 持有 `userSource`。
  - `GraphRenderer` 根据 `engineKey` 和 `renderedSource` 渲染预览。
  - `ParamPanel` 维护参数，`serializeParams` 拼入渲染源。
  - `ParadigmBindingStatus` 保留图范式绑定状态。
- 权限：
  - `canEdit = diagram?.can_edit ?? !isBuiltin`，控制源码读写和保存按钮。

### 2.2 `doc-collections/[documentId]`

- 数据读取：
  - `api.documents.get(documentId)`。
- 写操作：
  - `api.documents.update(...)` 保存标题、正文、标签、框架、附件。
  - `api.documents.runAutoTag(documentId)` 生成标签建议。
  - `api.documents.runExtraction(documentId, type)` 运行右侧模块抽取。
- 核心渲染/编辑：
  - `MarkdownView` 阅读模式。
  - `MarkdownSourceEditor` 编辑模式，SSR 关闭。
  - `TagInput` 标签编辑。
  - `DocSideModules` 右侧功能模块。
- 权限：
  - `isOwner` 为 false 时返回只读视图，隐藏写操作。

### 2.3 `analysis-templates`

- 当前只有 7 行：导入 `redirect` 并永久跳转到 `/skills`。
- 代码注释说明 task `202605200632-unify-skill-set` 已将「分析模板」并入统一「SKILL集」。
- `docs/access-pages.md` 与 onboarding 文档也标记 `/analysis-templates` 为 redirect → `/skills`。
- `/skills` 页面已使用 `PageHeader`、`FilterRail`、`AssetCard`、`AssetGrid`、`EmptyState`、`CardSkeleton` 等 HF 共享组件。

## 3. 已知问题

- `diagram-sets/[id]` 页头仍是手写 flex，未用 `PageHeader`；内置徽标使用 `amber`，违反「去金」。
- `diagram-sets/[id]` 加载、未找到、空存档状态仍偏旧式，未复用 HF 空态/骨架。
- `doc-collections/[documentId]` 页头、只读视图、标签展示、AI 建议按钮和空态仍偏旧式，`Sparkles` 使用 `text-amber-500`。
- `DocSideModules` 是右侧功能 chrome，但边框、按钮、空态还未完全收敛到中性 HF 风格。
- `analysis-templates` 与用户初始判断不同，不是可 HF 化的列表页；强行恢复列表会破坏旧路由兼容与「SKILL集」统一。

## 4. 影响上下游

- 本任务不改 API、不改数据结构、不改权限逻辑。
- 两个详情页视觉变化会影响编辑/阅读体验，但核心组件、hooks、mutation handler 必须保持。
- `DocSideModules` 只被文档详情页使用，样式修改影响范围可控。
- `analysis-templates` 不应产生新的数据请求或 UI 分叉。

## 5. 结论

- `diagram-sets/[id]`: editor/viewer，采用 chrome-only HF 收敛。
- `doc-collections/[documentId]`: editor/viewer，采用 chrome-only HF 收敛，含只读 chrome 与右侧模块 chrome。
- `analysis-templates`: redirect-only legacy route，保持功能，不做独立 UI。
