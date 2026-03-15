# 需求分析：图形模板完整功能

## 需求背景

图形模板模块需要成为一个完整可用的子系统，包括：预置模板库、多引擎渲染、用户编辑和模板分享。

## 目标

1. 后端：扩展 engine 验证（支持 mermaid/graphviz/d2/plantuml）
2. 后端：启动时自动批量导入预置系统模板到数据库（bootstrap 模式）
3. 后端：支持 visibility=system 的模板（公共模板库）
4. 后端：构建 D2 渲染 HTTP 服务（Go wrapper + d2 CLI）
5. 前端：图形模板画廊页 — 卡片带引擎渐变色+预览区
6. 前端：模板详情页 — 左源码/右渲染分栏
7. 部署：D2 renderer + PlantUML server 容器

## 精选模板数量

| 引擎 | 原始文件数 | 精选数 |
|------|-----------|--------|
| Mermaid (.mmd) | 20 | 8 |
| Graphviz (.dot) | 38 | 8 |
| D2 (.d2) | 77 | 10 |
| PlantUML (.puml/.md) | 8+ | 全部 (6-8) |

## 验收标准

1. 访问 /graph-templates 能看到预置模板画廊
2. 每张卡片显示引擎标识和模板名称
3. 点击卡片进入编辑器，左右分栏，可编辑源码实时渲染
4. Mermaid/Graphviz 客户端渲染，PlantUML/D2 服务端渲染
5. 所有容器正常启动
