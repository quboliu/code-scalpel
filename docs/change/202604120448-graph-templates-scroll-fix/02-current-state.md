# 现状分析

## 文档信息

- Task ID: `202604120448-graph-templates-scroll-fix`
- 日期: `2026-04-12`

## 当前功能实现位置

- 页面入口：`web/app/src/app/(dashboard)/graph-templates/page.tsx`
- 列表组件：`web/app/src/components/templates/template-list.tsx`
- 图预览组件：`web/app/src/components/graph-renderer/index.tsx`
- Dashboard 容器布局：`web/app/src/components/layout/immersive-mode.tsx`

## 关键代码路径

1. Dashboard 普通页面使用 `ImmersiveLayout`。
2. 非全宽页面内容挂载在 `<main className="... overflow-auto ...">` 中。
3. `/graph-templates` 页面渲染 `TemplateList`。
4. `TemplateList` 使用 `useInfiniteQuery` 分页请求模板，并通过监听 Dashboard 的 `<main>` 滚动来触发 `fetchNextPage()`。
5. 图模板卡片在首屏直接渲染 `GraphRenderer` 作为预览。

## 数据流与调用链

1. `TemplateList` 调用 `api.templates.list({ kind, page, page_size })` 获取模板分页数据。
2. 已加载模板在前端做搜索与引擎过滤。
3. 卡片预览使用 `template.default_version?.template_body || template.latest_version?.template_body`。
4. `GraphRenderer` 会异步渲染 SVG，并在一个 `overflow-auto` 容器内展示结果。

## 已知问题

1. `TemplateList` 认为 Dashboard 的 `<main>` 是页面滚动容器，这一判断与布局实现一致。
2. 图模板卡片中的 `GraphRenderer` 自身也是可滚动容器，且预览内容通常大于卡片可视区域。
3. 在列表页大面积鼠标悬停于图预览区域时，滚轮事件很可能被内层可滚动容器消费，导致外层 `<main>` 无法继续滚动，从用户视角表现为“页面卡在第一页不动”。
4. 当前仓库没有针对 `/graph-templates` 滚动行为的自动化测试。

## 相关模块、接口、配置

- 前端分页接口：模板列表 API
- 前端滚动恢复逻辑：`sessionStorage` 中的 `template-list-scroll`
- 前端图渲染组件：Mermaid / Graphviz / D2 / PlantUML 统一入口

## 可能受影响的上下游

- `/graph-templates` 模板卡片预览
- 其他使用 `GraphRenderer` 的编辑器或详情页

目前其他使用场景（如模板详情页、Studio 页面）需要保留可滚动预览能力，因此不适合直接把 `GraphRenderer` 的默认滚动能力全局移除。
