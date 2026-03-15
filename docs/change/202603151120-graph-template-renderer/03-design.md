# 方案设计

## 整体架构

```
浏览器
  ├─ Mermaid.js (前端渲染)
  ├─ @viz-js/viz (前端 WASM 渲染)
  ├─ POST /api/v1/render/d2 → 代理 → d2-renderer:3002
  └─ GET plantuml-server:8080/svg/~encoded~ → plantuml-server
```

## 变更清单

### 1. npm 依赖
- `mermaid` — Mermaid 前端渲染
- `@viz-js/viz` — Graphviz WASM 前端渲染

### 2. Docker Compose 新增服务
- `plantuml-server`：`plantuml/plantuml-server:jetty`，端口 8180
- `d2-renderer`：自建轻量 HTTP 服务（Go 二进制 + d2 CLI），端口 3002

### 3. 前端渲染组件
- `components/graph-renderer/index.tsx` — 统一渲染组件
  - 接收 `engine` + `source` props
  - mermaid/graphviz：调用前端 JS 库渲染为 SVG
  - d2/plantuml：调用后端 API 获取 SVG

### 4. 预置模板扩展
- 新增 graphviz 示例模板（经典有向图）
- 新增 d2 示例模板（系统架构图）
- 新增 plantuml 示例模板（时序图）

### 5. 列表页改造 (`template-list.tsx`)
- 卡片上半部分为渲染预览区（固定高度，渲染 default version 的 template_body）
- 下半部分为文本信息（名称、摘要、标签）

### 6. 详情页改造 (`[templateId]/page.tsx`)
- 替换当前双表单布局
- 新布局：左侧源码编辑器（Monaco 或 Textarea with monospace）+ 右侧实时渲染预览
- 底部保留版本历史

### 7. 引擎选择扩展
- 创建表单 engine 选项：mermaid / graphviz / d2 / plantuml

## 实施顺序

1. npm 依赖安装 + 渲染组件开发
2. Docker 渲染服务部署
3. 预置模板扩展
4. 列表页改造
5. 详情页改造
6. 构建验证
