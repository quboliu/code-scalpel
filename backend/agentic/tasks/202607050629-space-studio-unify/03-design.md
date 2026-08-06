# 03-设计：Space × Studio 统一

task: 202607050629-space-studio-unify
（02-current-state 见两份勘察报告摘录；关键事实：Studio 与 Space 页编辑器已共用
workbench/draw 与 doc-collection 组件，差异仅在壳层；Studio store 是接口化接缝
（ADR-0005）；space 后端 RenameItem 仅改 path 不动内容；迁移走 bootstrap 幂等例程。）

## 总架构决策：统一壳（unified shell）

`/codesets/[id]/space` 不再维护独立 SpaceShell 壳层，改为渲染与 Studio 同一个
壳组件的「codeset 只读模式」：

- StudioShell 增加 `scope`（`{kind:'personal'} | {kind:'codeset', projectId}`）
  与 `readOnly` 两个维度。
- StudioStore 由单例改为 scope 工厂：personal → 现有 realStore；
  codeset → 新增 spaceStore 适配器（实现同一 StudioStore 接口，映射到
  api.space.tree/content/updateContent/createItem/rename/delete/upload）。
- 节点模型适配：SpaceNode(path 树) → StudioNode(id=path, parentId=父path)，
  file_kind→engine/fileType 映射；CanvasPane 补 csv（复用 Space 页 CsvEditor）
  与 image（复用 ImageViewer）分发。

### ① Space 页（readOnly 模式）
- 保留：文件树、多文件查看（md/图/csv/image）、大纲、上传、删除、
  Lexicon 面板、Cody AI 对话（挂在 codeset layout 层，天然保留，
  space_file 页面上下文注入照旧）。
- 移除：编辑输入、保存、新建文件/目录、重命名、移动（全部路由到 Studio）。
- 「编辑」按钮（工具栏 + 树右键）→ 跳 `/studio?space=<projectId>&path=<path>`。

### ② Studio Space 切换器
- FileTree 顶部下拉：分组「我的空间」（现有个人 studio 树，仅一项）与
  「项目空间」（api.projects 列表）。视觉分组 + 图标区分，个人空间为默认。
- 切 scope 时清空 selectedId/content/tabs，重拉树。

### ③ 编辑跳转 + 深链
- Studio 新增 URL 状态：`?space=<projectId>&path=<path>`（codeset scope）/
  `?doc=<nodeId>`（personal）。挂载时读取并定位；切换时 router.replace 同步。
- 编辑原地写回：spaceStore.saveContent 走 PUT /content 带 base_revision_id
  （OCC）。沿用 StudioShell 的 external-origin 不触发保存的 hydration 守卫；
  409 冲突 → 提示并重载。promote 机制保留不动。
- AI 面板：codeset scope 下禁用创作链路（doc-creation/draw-agent 硬绑
  document/diagram_set id，space 文件没有），面板显示说明并引导用 Cody；
  后端等价入口记入 docs/backend-requests.md。

## ④ 后端产物路径（+M1 迁移）

### 新路径方案（平铺、可读、无 UUID）
`artifacts/<uuid>/<kind>/<name>` → **`artifacts/<name>`**（单层、名字即语义）：
lexicon.md / lexicon.csv / symbols.md / symbols.csv / project-profile.md /
architecture-overview.mmd。保留 `artifacts/` 顶层前缀是刻意的：
lexicon extractor 的 `NOT LIKE 'artifacts/%'` 自反馈排除与
knowledge_graph_space_loader 的前缀匹配都依赖它。

### 重跑策略（canonical=最新）
干净名永远指向最新版：发布前若 canonical 已存在，先把旧文件改名为
`<stem>.v<N>.<ext>`（N 递增，v1 最旧），再以干净名发布新文件。
满足「自动加后缀 + 默认展示新版本 + 旧版可手动删」；改名走仅改 path 的
轻量更新，space_item_id 不变。

### 迁移（bootstrap 幂等例程，参照 migrate_artifact_readme_to_profile.go）
- 匹配 `artifacts/<uuid>/<kind>/<name>` 三层旧结构 → 迁至新方案；同名多 run
  按时间升序编 v1..vN-1，最新拿干净名；更新 path/name/parent/path_ltree；
  清空的 uuid/kind 空目录行删除。
- 同步改写 generation_artifacts.artifact_meta 的 files.*.path 快照
  （按 space_item_id 对账）。
- knowledge_graph_space_loader 的 LIKE 模式改为新形状（兼容期同时匹配旧形状）。

## 实施顺序
M1 后端路径+迁移 → M2 Studio scope/切换器/深链/写回 → M3 Space 页换统一壳
→ M4 frontend-verify + 部署 + 文档。全程零功能损失对照 ①保留清单。
