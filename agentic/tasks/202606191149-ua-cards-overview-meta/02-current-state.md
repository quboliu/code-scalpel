# 现状分析

## 当前实现位置

- Cards 页面入口：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx`，并行请求 Map GeoJSON 与可选 native UA knowledge graph。
- Cards 模型构建：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts`，`buildUaCardsModel(data: MapGeoJSON)` 从 GeoJSON feature 派生 package、file、symbol、relation、layer 与统计。
- Project Overview 面板：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsProjectOverviewPanel.tsx`，当前标题固定使用 `locale.common.appName`，描述使用包/文件/符号统计句子。
- UA graph contract：`cardsUaGraphTypes.ts` 已定义 `CardsUaProjectMeta`，包含 `name/languages/frameworks/description/analyzedAt/gitCommitHash`；`cardsUaGraphGuards.ts` 已校验 native graph 的 `project`。
- Map GeoJSON 类型：`graph/map/_map/lib/geojsonApi.ts` 的 `MapGeoJSON.properties` 目前仅声明 layout、scale、world、counts。

## UA 参考

用户给定的 worktree 参考路径在本 worktree 中没有实际软链接；通过主仓库软链接定位到 `/home/quboliu/WorkSpace/Test/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/ProjectOverview.tsx`。原生 UA 面板直接从 `graph.project` 展示：

- `project.name`
- `project.description`
- `project.languages`
- `project.frameworks`
- `project.analyzedAt`

对应 locale 使用 `projectOverview.languages/frameworks` 与 `common.analyzed`。

## 当前能力结论

- `CardsGraphModel` 目前没有 `project` 字段，不能承载 project meta。
- `CardsProjectOverviewPanel` 没有读取真实项目名称、描述、语言、框架、分析时间。
- 当前语言 section 由 `buildLanguageRows(model.files)` 从文件扩展名派生，属于 fallback 统计，不是真实 `project.languages`。
- native UA knowledge graph 虽然有 `project`，但当前只被转换为 `CardsKnowledgeGraph` 用在 knowledge mode，没有接到 CardsGraphModel 的 Project Overview。
- 后端 knowledge graph 响应已有 `CardsUaProjectMeta`；Map GeoJSON 后端当前只写 layout/counts，未确认会包含 project meta。因此前端需要支持可选 `properties.project`，并保留缺失 fallback。

## 调用链

`CardsGraphPage` → `fetchMapGeoJSON` → `buildUaCardsModel` → `CardsGraphView` → `CardsSidebar` → `CardsProjectOverviewPanel`

## 已知问题

- Project Overview 标题固定为应用名，不能反映当前项目。
- 描述固定为派生统计，无法展示 UA 原生项目描述。
- 语言显示来自文件扩展名，不能反映 UA graph project meta 的真实语言列表。
- 缺少 framework 展示。
- 缺少 project meta / fallback 的专门测试。

## 上下游影响

- 上游：Map GeoJSON 顶层 `properties.project` 若未来出现，应被前端模型保留。
- 下游：Project Overview 面板使用 `model.project`，缺失时继续使用现有统计行为。
- 不影响 LearnPanel、live smoke、Graph canvas 布局或后端 API。
