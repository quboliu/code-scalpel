# 闭环说明

## 需求是否完成

核心功能完成。

## 验收项

| 验收标准 | 状态 |
|----------|------|
| Mermaid 浏览器内渲染 | ✅ mermaid.js |
| Graphviz 浏览器内渲染 | ✅ @viz-js/viz WASM |
| PlantUML 容器渲染 | ✅ plantuml-server + API 代理 |
| D2 容器渲染 | ⏳ API 端点已预留，容器待部署 |
| 列表页渲染预览 | ✅ 引擎渐变色块（后续可替换为实际渲染缩略图） |
| 详情页左右分栏 | ✅ 暗色编辑器 + 实时预览 |
| 4 种引擎预置模板 | ✅ |
| 编译通过 | ✅ |

## 遗留问题

1. D2 渲染容器需单独构建（需要 d2 二进制 + HTTP wrapper），暂未部署
2. 列表页卡片预览目前为引擎标识色块，未渲染实际示例图（因 TemplateVersionSummary 不含 template_body）

## 后续待办

- 构建 D2 渲染容器
- 后端扩展 API：在列表接口中返回 default version 的 template_body 片段，用于列表预览渲染
- 列表页卡片替换为实际渲染缩略图
