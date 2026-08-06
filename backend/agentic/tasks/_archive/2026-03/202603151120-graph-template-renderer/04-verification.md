# 验证说明

## 构建验证
- `go build ./...` — Go 后端编译通过
- `npx next build` — 前端编译通过
- `docker compose up -d frontend server plantuml-server` — 所有容器启动正常

## 功能验证

### 渲染器
- Mermaid：前端 mermaid.js 客户端渲染
- Graphviz：前端 @viz-js/viz WASM 客户端渲染
- PlantUML：plantuml-server Docker 容器 + API 代理
- D2：API 端点已预留（/render/d2），容器后续按需部署

### 列表页
- 图形模板卡片顶部显示引擎渐变色块 + 引擎名称
- 每种引擎对应不同配色方案

### 详情页
- 左右分栏：左侧暗色源码编辑器，右侧实时渲染预览
- 支持 mermaid/graphviz/d2/plantuml 四种引擎
- 版本历史可点击 Preview 加载到编辑器

### 引擎选择
- 创建模板时可选 Mermaid / Graphviz / D2 / PlantUML
