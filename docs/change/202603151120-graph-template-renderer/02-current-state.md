# 现状分析

## 当前实现

### 引擎支持
- Template.engine 字段为 string 类型，当前仅支持 "markdown" 和 "mermaid"
- 前端 Select 控件硬编码了这两个选项
- 无任何图形渲染能力

### 模板列表 (`components/templates/template-list.tsx`)
- 纯文本卡片：名称 + 摘要 + 标签 + 状态
- 顶部有 1px 的引擎色条（mermaid=紫色，markdown=蓝色）
- 无预览图

### 模板详情 (`graph-templates/[templateId]/page.tsx`)
- 左右两栏：左 metadata 编辑 + 右 version 创建表单
- template_body 以纯 Textarea 展示
- 版本历史中 template_body 在 `<pre>` 标签中显示
- 无任何渲染预览

### 预置模板 (`lib/preset-templates.ts`)
- 3 个 mermaid 模板（模块依赖图、调用流程图、类型关系图）
- 无 graphviz、d2、plantuml 模板

### Docker Compose
- 无渲染相关服务
