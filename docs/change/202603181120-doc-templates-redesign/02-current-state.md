# 现状分析

## 文档模板列表页 (`/doc-templates`)

- 条件显示创建表单（`showCreate` 状态控制）
- 引擎选项：markdown、mermaid
- 没有 slug 预览
- 按钮样式与图表模板不同

## 文档模板详情页 (`/doc-templates/[templateId]`)

- 旧式元数据表单（summary、tags、status、visibility）+ 版本创建表单
- 版本创建需要填写：title、system_prompt、instruction_prompt、template_body、content_schema(JSON)、theme_config(JSON)、validation_rules(JSON)、is_default
- 版本历史用 `<details>` 展开显示 template_body 和 JSON payload
- 没有实时预览
- 没有添加到 Codeset 功能
- 没有时间线样式的版本历史

## 图表模板详情页 (`/graph-templates/[templateId]`) — 目标参考

- 顶部：返回按钮 + 模板名 + 引擎 Badge + 添加到 Codeset + 保存存档
- 中间：左右分栏（Source 编辑器 + 实时预览 GraphRenderer）
- 下方：参数面板 + 时间线存档点
- 简洁高效的交互模式

## 差异点

| 功能 | doc-templates 详情页 | graph-templates 详情页 |
|------|---------------------|----------------------|
| 编辑器 + 预览 | 无 | 有（左右分栏） |
| 保存存档 | 无（复杂版本表单） | 有（一键存档） |
| 添加到 Codeset | 无 | 有 |
| 版本历史 | `<details>` 展开 | 时间线样式 |
| 参数面板 | 无 | 有 |
| 元数据编辑 | 有 | 无（简化） |
