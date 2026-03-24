# 方案设计

## 候选方案

1. **修改列表 API**：让 `TemplateVersionSummary` 返回 `theme_config` — 改动大，影响其他消费者
2. **交换存储位置**：范文存 `template_body`，框架存 `theme_config.framework` — 不改 API/DB，最小改动

## 最终方案：交换存储位置

### 变更点清单

| 文件 | 变更 |
|------|------|
| `seed_templates.go` | `TemplateBody` = exampleBody, `ThemeConfig` = `{"framework": frameworkBody}` |
| `[templateId]/page.tsx` | `extractExampleArticle` → `extractFramework`，读 `theme_config.framework`；左侧显示 framework，右侧显示 userSource |
| `template-list.tsx` | Markdown 卡片预览改用 ReactMarkdown 渲染，截取前 800 字符 |

### 兼容性

- 仅影响 seed 数据（系统内置模板），不影响用户自建模板
- 需要清库重新 seed 才能生效（开发环境正常操作）

### 回滚方案

还原三个文件改动，清库重新 seed 即可。
