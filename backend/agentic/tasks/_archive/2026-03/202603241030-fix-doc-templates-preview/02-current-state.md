# 现状分析

## 当前实现

### seed_templates.go

- `TemplateBody` = 模板框架（frameworkBody）
- `ThemeConfig` = `{"example_article": exampleBody}`

### 详情页 [templateId]/page.tsx

- `extractExampleArticle()` 从 `theme_config.example_article` 读范文
- `userSource` 初始化自 `template_body`（框架）
- 左侧显示 `userSource`（框架），右侧显示 `exampleArticle`
- `hasExampleArticle` 控制双栏/单栏布局
- save mutation 传 `{ example_article, doc_params }`

### 列表页 template-list.tsx

- 卡片预览取 `template_body`（当前是框架）
- Markdown 内容用 `<pre>` 纯文本渲染

## 问题

列表 API 的 `TemplateVersionSummary` 只返回 `template_body`，不含 `theme_config`。所以卡片只能拿到框架，无法显示范文。
