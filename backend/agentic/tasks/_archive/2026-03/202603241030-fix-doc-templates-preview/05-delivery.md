# 交付总结与闭环

## 变更说明

### 改了什么

交换文档模板的存储位置，使列表页卡片能预览范文内容：

1. **seed_templates.go**：`template_body` 存范文，`theme_config.framework` 存模板框架
2. **详情页**：从 `theme_config.framework` 读框架，`template_body` 直接作为范文显示
3. **列表卡片**：Markdown 预览改为 ReactMarkdown 渲染（替代原 `<pre>` 纯文本）

### 为什么这么改

列表 API 的 `TemplateVersionSummary` 只返回 `template_body`，不含 `theme_config`。交换存储位置是最小改动方案，无需修改 API 接口或数据库结构。

### 改动文件

| 文件 | 改动类型 |
|------|---------|
| `internal/bootstrap/seed_templates.go` | 交换 body/themeConfig 赋值 |
| `web/app/src/app/(dashboard)/doc-templates/[templateId]/page.tsx` | extractFramework + 布局数据源调整 |
| `web/app/src/components/templates/template-list.tsx` | Markdown 预览改为 ReactMarkdown |

### 配置/接口/数据变更

- 无 API 接口变更
- 无数据库 schema 变更
- seed 数据格式变更（需清库重新 seed）

## 闭环验收

### 需求完成情况

- [x] Go 编译通过
- [x] 旧引用全部清除（grep 验证）
- [x] 列表卡片改为 ReactMarkdown 渲染
- [x] 详情页左框架右范文
- [ ] 前端 TypeScript 编译 — 需安装依赖后验证
- [ ] 浏览器冒烟验证 — 需清库重新 seed 后验证

### 遗留问题

- worktree 未安装 node_modules，TypeScript 编译未实际执行
- 需清库重新 seed 才能看到新数据格式

### 上线建议

清库重新 seed 后可发布。
