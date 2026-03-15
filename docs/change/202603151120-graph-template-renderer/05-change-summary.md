# 修改说明

## 改了什么

1. 集成 4 种图形渲染引擎（Mermaid、Graphviz、D2、PlantUML）
2. 图形模板列表页改造 — 卡片带渐变色引擎标识
3. 图形模板详情页改造 — 左右分栏（暗色源码编辑器 | 实时渲染预览）
4. 部署 PlantUML 渲染服务容器
5. 新增 Graphviz/D2/PlantUML 预置示例模板

## 改动文件

| 文件 | 变更 |
|------|------|
| `web/app/src/components/graph-renderer/index.tsx` | **新增**：统一图形渲染组件 |
| `web/app/src/components/templates/template-list.tsx` | **重写**：卡片带引擎渐变色块 |
| `web/app/src/app/(dashboard)/graph-templates/page.tsx` | **修改**：引擎选项扩展为 4 种 |
| `web/app/src/app/(dashboard)/graph-templates/[templateId]/page.tsx` | **重写**：左右分栏布局 |
| `web/app/src/lib/preset-templates.ts` | **修改**：新增 3 种引擎预置模板 |
| `web/app/src/lib/api.ts` | **修改**：engine 类型放宽为 string |
| `pkg/api/router.go` | **修改**：新增 /render/plantuml 代理端点 |
| `deployments/docker-compose.yml` | **修改**：新增 plantuml-server 服务 |
| `web/app/package.json` | **修改**：新增 mermaid、@viz-js/viz 依赖 |
