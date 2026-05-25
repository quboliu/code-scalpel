# 需求分析：文档模板页面改造

## 需求背景

文档模板列表页和详情页与图表模板页面的交互逻辑不一致。用户要求文档模板页面（`/doc-templates` 和 `/doc-templates/[templateId]`）改造为与图表模板页面（`/graph-templates` 和 `/graph-templates/[templateId]`）相同的逻辑和风格。

## 目标

1. 文档模板列表页与图表模板列表页风格一致
2. 文档模板详情页改为：Source 编辑器 + 预览 + 参数面板 + 时间线存档点 + 添加到 Codeset

## 非目标

- 不改变图表模板页面
- 不改变后端 API

## 验收标准

1. 列表页风格与 graph-templates 一致（toggle 按钮、slug 预览、引擎选择）
2. 详情页具备：编辑器 + 预览、保存存档、添加到 Codeset、时间线版本历史
3. 编译无错误
4. 部署到 Docker 后可正常使用
