# 需求分析

## 需求背景

文档模板列表页卡片预览显示的是模板框架（skeleton），而非范文（example article）。原因是 `TemplateVersionSummary`（列表 API 返回）只包含 `template_body`，不包含 `theme_config`。当前存储方式为 `template_body` = 框架，`theme_config.example_article` = 范文，因此卡片只能显示框架。

## 目标

- 列表页卡片预览显示范文内容（而非空洞的模板框架）
- 详情页仍然能同时展示框架和范文
- 卡片预览改为 Markdown 渲染（而非纯文本 `<pre>`）

## 非目标

- 不改 API 接口
- 不改数据库 schema
- 不改 markdown 文件内容

## 方案

交换存储位置：
- `template_body` = 范文（example article）
- `theme_config.framework` = 模板框架

## 影响范围

- `internal/bootstrap/seed_templates.go` — seed 逻辑
- `web/app/src/app/(dashboard)/doc-templates/[templateId]/page.tsx` — 详情页
- `web/app/src/components/templates/template-list.tsx` — 列表卡片预览

## 验收标准

1. Go 编译通过
2. 列表页卡片显示范文 Markdown 渲染预览
3. 详情页左侧显示框架，右侧显示范文
4. 保存存档时 theme_config 包含 framework 字段
