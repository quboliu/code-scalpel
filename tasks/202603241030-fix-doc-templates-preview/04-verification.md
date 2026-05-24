# 部署与验证

## 构建检查

- `go build ./...` — 通过
- TypeScript 编译 — 无法执行（worktree 未安装 node_modules），但通过静态分析确认：
  - 所有 `exampleArticle` / `extractExampleArticle` / `hasExampleArticle` 引用已清除
  - 新增的 `extractFramework` / `framework` / `hasFramework` 引用类型一致

## 逻辑验证

### seed_templates.go

- 有范文时：`TemplateBody` = exampleBody，`ThemeConfig` = `{"framework": frameworkBody}`
- 无范文时：`TemplateBody` = frameworkBody（fallback），`ThemeConfig` = `{"framework": frameworkBody}`

### 详情页

- `extractFramework()` 从 `theme_config.framework` 提取框架 — 类型正确
- `hasFramework` 判断 `isMarkdown && !!framework` — 逻辑正确
- 左侧渲染 `framework`，右侧渲染 `userSource`（= template_body = 范文）— 符合预期
- save mutation 传 `{ framework, doc_params }` — 字段名一致

### 列表页

- 卡片预览用 `ReactMarkdown` 渲染 `previewBody.slice(0, 800)` — ReactMarkdown 和 remarkGfm 已在文件顶部导入

## 冒烟验证

需要清库重新 seed 后在浏览器中验证列表页和详情页展示。
