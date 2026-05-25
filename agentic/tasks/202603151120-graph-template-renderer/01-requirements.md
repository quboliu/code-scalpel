# 需求分析：图形模板渲染器集成

## 需求背景

当前图形模板模块仅存储 mermaid 文本，无法渲染预览。需要：
1. 模板列表页每张卡片展示示例图的渲染预览图
2. 模板详情页左右分栏：左侧源码编辑器，右侧实时渲染
3. 支持多种图形引擎：Mermaid、Graphviz、D2、PlantUML
4. 各渲染器独立部署、独立更新

## 目标

1. 部署 4 种图形渲染器（独立容器）
2. 扩展引擎类型：新增 graphviz、d2、plantuml
3. 为每种引擎预置示例模板（含示例图源码）
4. 列表页：HuggingFace Spaces 风格卡片，显示渲染后的示例图预览
5. 详情页：左右分栏（源码 | 渲染预览）

## 非目标

- 不修改后端 Template 模型结构（engine 字段已是 string，直接扩展值即可）
- 不修改文档模板功能

## 渲染器架构

| 引擎 | 渲染方式 | 部署 |
|------|---------|------|
| Mermaid | 前端 JS (mermaid.js) | npm 依赖，无需独立容器 |
| Graphviz | 前端 WASM (@viz-js/viz) | npm 依赖，无需独立容器 |
| D2 | 后端容器 (terrastruct/d2) | Docker 容器 + HTTP 代理 |
| PlantUML | 后端容器 (plantuml-server) | Docker 容器，原生 HTTP |

## 验收标准

1. Mermaid、Graphviz 可在浏览器内直接渲染
2. D2、PlantUML 通过后端容器渲染
3. 模板列表页显示渲染预览
4. 模板详情页左右分栏展示
5. 4 种引擎各有预置示例模板
6. 编译通过、容器可启动
