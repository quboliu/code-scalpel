# M1 S7 前端适配现状分析

## 当前实现位置

- API 类型集中在 `web/app/src/lib/api.ts`，DiagramSet 仍存在 `published_version_no` 类型字段。
- DiagramSet 页面位于 `web/app/src/app/(dashboard)/diagram-sets/`，详情抽屉用 `published_version_no != null` 判断发布。
- 绘图 Studio / Workbench 位于 `web/app/src/app/(dashboard)/workbench/draw/`，本地类型仍把发布状态映射为 `publishedVersionNo`。
- 文档集合页 `web/app/src/app/(dashboard)/doc-collections/page.tsx` 用 `published_revision_id` 判断文档公开状态。
- 文档范式组件 `web/app/src/components/doc-collection/ParadigmWorkspace.tsx` 只展示 `visibility`，缺少 publish / unpublish。
- 图范式组件 `web/app/src/components/diagram-paradigm/DiagramParadigmWorkspace.tsx` 已有 fork，缺少 publish / unpublish。
- Market 页面 `web/app/src/app/(dashboard)/market/page.tsx` fork 失败统一显示固定文案。

## 关键路径

- 列表接口返回类型 → 页面卡片 / 抽屉 / 快速预览状态展示。
- 范式列表 / 详情类型 → 工作台列表按钮 → publish / unpublish API → 列表刷新。
- fork API 抛出的错误 → catch 分支 → toast 展示。

## 已知问题

- `published_version_no` 仍在多个类型和组件里出现，已不符合新契约。
- Document 公开状态仍有位置依赖 `published_revision_id`，而后端规定 `visibility` 才是 canonical。
- DiagramSet 的 `source_kind` 合法用途应限于来源标记和 builtin 徽标，不能替代可见性判定。
- 范式类型缺少 `published_version_id`，无法展示「默认版本领先发布帧」。

## 上下游影响

- 上游：后端 S1-S6 已切字段与端点，前端必须随之适配。
- 下游：资产模块、Market、工作台和范式页面的状态展示、发布操作、fork 错误提示。
