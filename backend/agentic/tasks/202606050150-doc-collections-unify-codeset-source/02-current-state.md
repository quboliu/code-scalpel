# 02 现状分析

## 数据源

- 内置文档：`documentsQuery` → `allDocuments: DocumentItem[]`；经 `documents` useMemo（L215）做 search + activeTags 过滤 + 置顶排序。
- codeset 文件：`spaceMarkdownQuery`（L206，`api.space.listMyFiles({ kinds:'markdown', page_size:50 })`）→ `spaceMarkdownFiles: SpaceFileItem[]`。

## 渲染现状（page.tsx）

- L424-519 文章 TabsContent：grid 容器渲染 `documents.map`（grid→DocCard / list→DocListItem）；空态判 `documents.length===0`（L432）。
- L521-529：独立渲染 `<SpaceFilesSection>`（紧凑小卡 + promote 逻辑，组件定义 L546-643）。
- `documents`（过滤后）仅 L432 / L457 两处用。

## SpaceFileItem 字段（lib/api.ts:578）

`id / project_id / project_name / path / name / file_kind / updated_at`。无 markdown body、tags、word_count、icon、is_pinned。

## 可复用件

- `DocCard` 外壳 class（article + 图标块 + footer）、`DocListItem` 行结构、`formatDate`、promote mutation（现在 SpaceFilesSection 内 L558）。
- 工具条 Tags 下拉（L296-358）可作「来源」下拉的样式参照；`DropdownMenu*` 已 import。
- lucide 已 import 一批；需新增 `FolderGit2` 作 codeset 来源图标。

## 影响面

仅 `web/app/src/app/(dashboard)/doc-collections/page.tsx`。`SpaceFilesSection` 组件将被新卡 + 合并网格取代（移除）。
